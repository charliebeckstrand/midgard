import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, frames, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { hasIntermediate, sampleTravel, sampleWindow, settledRect } from '../helpers/sample'
import { budget, pause } from '../helpers/wall-clock'

/**
 * The travel of a dialog back to its full box when the on-screen keyboard is at
 * rest. Chromium shows no keyboard, so each case sets the height of the visual
 * viewport and sends its `resize`. The half with reduced motion is
 * `reduced-motion/overlay-keyboard-travel.test.tsx`.
 */

const KEYBOARD = 300

/** Sets the height of the visual viewport and sends its `resize`. */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** The keyboard goes up for the field of the dialog. */
function keyboardUp() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})

	setViewportHeight(window.innerHeight - KEYBOARD)
}

/** The field loses the focus, and the keyboard goes down. */
function keyboardDown() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).blur()
	})

	setViewportHeight(window.innerHeight)
}

/** Makes the content of the panel shorter, and reads the travel of the panel. */
function shrinkContent(panel: HTMLElement) {
	const from = panel.getBoundingClientRect().height

	screen.getByTestId('content').style.height = '100px'

	return sampleTravel(panel, from, naturalHeight(panel))
}

/** The height that the content of `panel` asks for. */
function naturalHeight(panel: HTMLElement): number {
	const pinned = panel.style.height

	panel.style.height = ''

	const { height } = panel.getBoundingClientRect()

	panel.style.height = pinned

	return height
}

/** A dialog that is taller than the room over the keyboard, at rest. */
async function renderDialog(height: 'auto' | 'fit') {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel height={height} footer={false} aria-label="Search">
				<Input aria-label="Name" />
				<div data-testid="content" style={{ height: window.innerHeight - KEYBOARD }} />
			</DialogPanel>
		</Dialog>,
	)

	return settledRect(getSlot(document.body, 'dialog'), { frames: 5 })
}

describe('the travel of a dialog after the on-screen keyboard', () => {
	it.for(['auto', 'fit'] as const)(
		'moves a dialog with height %s to its rest place in one motion',
		async (height, { signal }) => {
			const panel = await renderDialog(height)

			signal.throwIfAborted()

			const rest = panel.getBoundingClientRect()

			keyboardUp()

			// A `fit` panel pins its height until its travel down to the fit lands.
			// The observer of the panel starts the travel two frames later at most.
			await frames(2)

			await waitFor(() => expect(panel.style.height).toBe(''), { timeout: budget(2000) })

			signal.throwIfAborted()

			const fitted = panel.getBoundingClientRect()

			expect(fitted.height).toBeLessThan(rest.height)

			const boxes = await sampleWindow(() => panel.getBoundingClientRect(), keyboardDown, {
				duration: 1200,
			})

			const heights = boxes.map((box) => box.height)

			const tops = boxes.map((box) => box.top)

			expect(hasIntermediate(heights, fitted.height, rest.height)).toBe(true)

			// The panel grows and never shrinks, and its top goes to its rest place
			// and never past it. A travel of the panel that chases the box does both.
			expect(heights).toEqual(heights.toSorted((a, b) => a - b))

			expect(Math.max(...tops)).toBeLessThanOrEqual(rest.top + 1)

			expect(heights.at(-1)).toBeCloseTo(rest.height, 0)

			expect(tops.at(-1)).toBeCloseTo(rest.top, 0)
		},
	)

	// The field keeps the focus, so the box stays fitted to the visual viewport
	// and writes its height again when the travel lands.
	it('lands on the visual viewport when the field keeps the focus', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		setViewportHeight(window.innerHeight - KEYBOARD / 2)

		await sampleTravel(box, fitted, window.innerHeight - KEYBOARD / 2)

		await pause(600)

		expect(box.offsetHeight).toBe(window.innerHeight - KEYBOARD / 2)
	})

	it('travels to a new height of the content after the box is at rest', async ({ signal }) => {
		const panel = await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		keyboardDown()

		await waitFor(() => expect(box.style.height).toBe(''), { timeout: budget(3000) })

		await settledRect(panel, { frames: 5 })

		signal.throwIfAborted()

		await shrinkContent(panel)
	})

	it('fits the box at once when the keyboard comes back in the travel', async ({ signal }) => {
		const panel = await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		keyboardDown()

		await waitFor(() => expect(box.offsetHeight).toBeGreaterThan(fitted), {
			timeout: budget(2000),
			interval: 10,
		})

		signal.throwIfAborted()

		keyboardUp()

		expect(box.offsetHeight).toBe(fitted)

		// A travel that goes on would move the box in the next frames.
		await pause(300)

		expect(box.offsetHeight).toBe(fitted)

		// The panel follows the box no more, so a change of its content travels.
		await waitFor(() => expect(panel.style.height).toBe(''), { timeout: budget(2000) })

		signal.throwIfAborted()

		await shrinkContent(panel)
	})

	// iOS Chrome changes the visual viewport on each frame while the keyboard goes
	// down. The steps together last longer than the rest of the keyboard.
	it('holds the box while the keyboard goes down over many frames', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		// A slow frame of a loaded machine would be a rest, so the case fakes the timer.
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		for (const covered of [240, 180, 120, 60, 0]) {
			signal.throwIfAborted()

			setViewportHeight(window.innerHeight - covered)

			vi.advanceTimersByTime(60)

			// A travel that starts too early changes the height on its first frames.
			await frames(2)

			expect(box.offsetHeight).toBe(fitted)
		}
	})

	it('holds the box when the keyboard comes back before its rest', async ({ signal }) => {
		await renderDialog('fit')

		signal.throwIfAborted()

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		keyboardDown()

		keyboardUp()

		await pause(300)

		expect(box.offsetHeight).toBe(fitted)
	})
})
