import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { rows, traps } from '../../a11y/cases'
import { renderUI, screen, waitFor } from '../../helpers'
import { tabbables } from '../helpers/tabbables'

/**
 * Modal focus-trap gate (real floating engine). Sweeps the trap corpus
 * (`a11y/cases/traps.tsx`) (the modal Overlay family) asserting the trap a
 * keyboard or screen-reader user depends on (WCAG 2.4.3 / 2.1.2): opening
 * pulls focus off the trigger into the surface, real Tab keystrokes wrap
 * within it in both directions, and Escape dismisses and returns focus to the
 * trigger.
 *
 * jsdom resolves tabbability to zero-size; floating-ui's focus guards never
 * engage there, and the `browser` project mocks `@floating-ui/react` away.
 * This project keeps the engine real (the `floating-ui` project in
 * vitest.browser.config.ts). Real keystrokes are required: testing-library
 * simulation strands focus on a guard sentinel.
 *
 * The wrap must complete in the keystroke. A second Tab that comes before the
 * next frame, such as a held Tab on a busy page, otherwise starts from the
 * guard and leaves the surface. Each case holds the frames while it presses
 * Tab two times.
 */

/**
 * Runs `press` while `requestAnimationFrame` holds its callbacks, then runs
 * the held callbacks that no code cancelled. A focus move that waits for a
 * frame thus has not run when `press` resolves. When `press` fails, the setups
 * restore the spies, and the held callbacks do not run.
 */
async function withoutFrames(signal: AbortSignal, press: () => Promise<void>) {
	const held = new Map<number, FrameRequestCallback>()

	let id = 0

	const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
		id += 1

		held.set(id, callback)

		return id
	})

	const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((handle) => {
		held.delete(handle)
	})

	await press()

	signal.throwIfAborted()

	request.mockRestore()

	cancel.mockRestore()

	for (const callback of held.values()) callback(performance.now())
}

describe('a11y focus trap (real browser): modal family', () => {
	it.for(rows(traps))(
		'%s contains Tab and restores focus on Escape',
		async ([_name, { trigger, element, surface }], { signal }) => {
			renderUI(element)

			await userEvent.click(screen.getByRole('button', { name: trigger }))

			const panel = await surface()

			// Opening moves keyboard focus into the surface, off the trigger.
			await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))

			expect(screen.getByRole('button', { name: trigger, hidden: true })).not.toHaveFocus()

			const focusables = tabbables(panel)

			const first = focusables[0] as HTMLElement

			const last = focusables[focusables.length - 1] as HTMLElement

			expect(first).toBeDefined()

			// Forward Tab from the last focusable wraps back to the first in the
			// keystroke, so a second Tab before the next frame stays in the surface…
			last.focus()

			signal.throwIfAborted()

			await withoutFrames(signal, async () => {
				await userEvent.keyboard('{Tab}')

				expect(first).toHaveFocus()

				await userEvent.keyboard('{Tab}')

				expect(panel.contains(document.activeElement)).toBe(true)
			})

			// …and backward Tab from the first wraps to the last.
			first.focus()

			signal.throwIfAborted()

			await withoutFrames(signal, async () => {
				await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

				expect(last).toHaveFocus()

				await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

				expect(panel.contains(document.activeElement)).toBe(true)
			})

			// Escape dismisses the surface and returns focus to the trigger.
			await userEvent.keyboard('{Escape}')

			await waitFor(() => expect(panel.isConnected).toBe(false))

			// Re-query: the trigger node may be recreated across the open/close cycle.
			await waitFor(() => expect(screen.getByRole('button', { name: trigger })).toHaveFocus())
		},
	)
})
