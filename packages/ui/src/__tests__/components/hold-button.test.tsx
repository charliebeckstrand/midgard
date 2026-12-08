import { screen, waitFor } from '@testing-library/react'
import { animate } from 'motion'
import type { FormEvent } from 'react'
import { Activity } from 'react'
import { beforeEach, describe, expect, vi } from 'vitest'
import type { HoldButtonProps } from '../../components/hold-button'
import { HoldButton } from '../../components/hold-button'
import { holdButtonHint } from '../../components/hold-button/hold-button-hint-loader'
import { useEscapeLayer } from '../../hooks/use-escape-layer'
import { ControlScope } from '../../primitives/control/context'
import {
	act,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	noop,
	present,
	renderUI,
} from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'
import { stubAnimate } from '../helpers/stub-animate'

// The first arm of a HoldButton loads its hint chunk, and `sequence.shuffle`
// decides which case of the file is the first to arm. Under the fake clock,
// `waitFor` moves fake time and gives the import almost no real time, so the
// first case that waits on the hint failed with a cold module cache. The load
// before the cases gives each case the state of a page that already loaded the
// hint. It is a top-level await, as in `setup/grid-modules.ts`, because an
// import has no time limit and a hook does (CONVENTIONS.md §10.14).
await holdButtonHint.load()

beforeEach(stubAnimate)

/** A plain primary press. jsdom gives a synthetic pointer event `isPrimary: false`. */
const PRESS = { isPrimary: true, button: 0 }

/** Renders a HoldButton with `props` and the label "Hold", and gives its button. */
function renderHold(props: HoldButtonProps = {}) {
	const view = renderUI(<HoldButton {...props}>Hold</HoldButton>)

	return { ...view, el: getSlot(view.container, 'hold-button') }
}

describe('HoldButton', () => {
	it('renders a button with data-slot="hold-button"', () => {
		const { el } = renderHold()

		expect(el).toBeInTheDocument()

		expect(el.tagName).toBe('BUTTON')
	})

	it('takes a caller data-slot rename', () => {
		const { container } = renderUI(<HoldButton data-slot="delete-hold">Hold</HoldButton>)

		// No library selector reads this anchor, so a wrapper can rename the leaf
		// it renders (CONVENTIONS.md §3.9).
		expect(bySlot(container, 'delete-hold')).toBeInTheDocument()

		expect(bySlot(container, 'hold-button')).toBeNull()
	})

	it('cancels a keyboard hold on blur instead of completing after focus loss', async ({
		clock,
	}) => {
		const onHoldComplete = vi.fn()

		const onHoldCancel = vi.fn()

		const { el } = renderHold({ duration: 500, onHoldComplete, onHoldCancel })

		fireEvent.keyDown(el, { key: ' ' })

		// Tab-away routes the keyup elsewhere; the irreversible action must
		// not fire for an unfocused control.
		fireEvent.blur(el)

		await clock.advance(600)

		expect(onHoldComplete).not.toHaveBeenCalled()

		expect(onHoldCancel).toHaveBeenCalledOnce()
	})

	it('cancels a keyboard hold when the window loses focus', async ({ clock }) => {
		const onHoldComplete = vi.fn()

		const { el } = renderHold({ duration: 500, onHoldComplete })

		fireEvent.keyDown(el, { key: ' ' })

		fireEvent.blur(window)

		await clock.advance(600)

		expect(onHoldComplete).not.toHaveBeenCalled()
	})

	it('ignores releasing the other activation key mid-hold', async ({ clock }) => {
		const onHoldComplete = vi.fn()

		const onHoldCancel = vi.fn()

		const { el } = renderHold({ duration: 500, onHoldComplete, onHoldCancel })

		// Space starts the hold; pressing and releasing Enter must not abort it.
		fireEvent.keyDown(el, { key: ' ' })

		fireEvent.keyDown(el, { key: 'Enter' })

		fireEvent.keyUp(el, { key: 'Enter' })

		expect(onHoldCancel).not.toHaveBeenCalled()

		await clock.advance(600)

		expect(onHoldComplete).toHaveBeenCalledOnce()

		// The initiating key's release after completion is a no-op.
		fireEvent.keyUp(el, { key: ' ' })

		expect(onHoldCancel).not.toHaveBeenCalled()
	})

	it('ignores repeated keydown events', () => {
		const onHoldStart = vi.fn()

		const { el } = renderHold({ onHoldStart })

		fireEvent.keyDown(el, { key: ' ' })

		fireEvent.keyDown(el, { key: ' ', repeat: true })

		expect(onHoldStart).toHaveBeenCalledOnce()
	})

	it('does not start when disabled', () => {
		const onHoldStart = vi.fn()

		const { el } = renderHold({ disabled: true, onHoldStart })

		fireEvent.pointerDown(el, PRESS)

		expect(onHoldStart).not.toHaveBeenCalled()
	})

	it('disables the button when disabled prop is set', () => {
		const { el } = renderHold({ disabled: true })

		expect(el).toBeDisabled()
	})

	// The handler composition block checks that onKeyDown and onKeyUp reach the caller.
	it.each([
		['onPointerDown', (el: HTMLElement) => fireEvent.pointerDown(el, PRESS)],
		['onPointerUp', (el: HTMLElement) => fireEvent.pointerUp(el)],
		['onPointerCancel', (el: HTMLElement) => fireEvent.pointerCancel(el)],
		['onPointerLeave', (el: HTMLElement) => fireEvent.pointerLeave(el)],
	] as const)('forwards %s to the caller', (prop, fire) => {
		const handler = vi.fn()

		const { el } = renderHold({ [prop]: handler })

		fire(el)

		expect(handler).toHaveBeenCalledOnce()
	})

	// On macOS a Ctrl-click is the secondary click. It sends button 0 with Ctrl and opens a
	// context menu, which can take the release, so a hold that it starts would complete.
	it.each([
		['a secondary button', { isPrimary: true, button: 2 }],
		['a macOS Ctrl-click', { isPrimary: true, button: 0, ctrlKey: true }],
		['a pointer that is not primary', { isPrimary: false, button: 0 }],
	])('starts no hold on %s', (_name, init) => {
		const onHoldStart = vi.fn()

		const { el } = renderHold({ onHoldStart })

		fireEvent.pointerDown(el, init)

		expect(onHoldStart).not.toHaveBeenCalled()
	})

	it('writes type="button" when the caller gives no type', () => {
		const { el } = renderHold()

		expect(el).toHaveAttribute('type', 'button')
	})

	it('writes the caller type', () => {
		const { container } = renderUI(
			<form>
				<HoldButton type="submit">Delete</HoldButton>
			</form>,
		)

		expect(getSlot(container, 'hold-button')).toHaveAttribute('type', 'submit')
	})

	it('does not submit the form on a quick press', () => {
		const onSubmit = vi.fn((event: FormEvent) => event.preventDefault())

		const { container } = renderUI(
			<form onSubmit={onSubmit}>
				<HoldButton type="submit">Delete</HoldButton>
			</form>,
		)

		const el = getSlot(container, 'hold-button')

		// A quick press cancels the hold, but the browser sends a native click
		// after the pointer pair. That click must not submit the form, or the
		// hold gate stops nothing.
		fireEvent.pointerDown(el, PRESS)

		fireEvent.pointerUp(el)

		fireEvent.click(el)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('does not reset the form on a quick press', () => {
		const { container } = renderUI(
			<form>
				<input aria-label="Name" defaultValue="a" />
				<HoldButton type="reset">Clear</HoldButton>
			</form>,
		)

		const input = present<HTMLInputElement>(container.querySelector('input'), 'name input')

		input.value = 'b'

		fireEvent.click(getSlot(container, 'hold-button'))

		expect(input.value).toBe('b')
	})

	describe('hold completion', () => {
		onFakeClock()

		it('fires onHoldComplete after the hold duration elapses', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ duration: 1000, onHoldComplete })

			fireEvent.pointerDown(el, PRESS)

			await clock.advance(1000)

			expect(onHoldComplete).toHaveBeenCalledOnce()
		})

		it('submits the form with the button as the submitter when a submit hold completes', async ({
			clock,
		}) => {
			const onHoldComplete = vi.fn()

			const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
				event.preventDefault()

				return (event.nativeEvent as SubmitEvent).submitter
			})

			const { container } = renderUI(
				<form onSubmit={onSubmit}>
					<HoldButton type="submit" name="intent" value="delete" onHoldComplete={onHoldComplete}>
						Delete
					</HoldButton>
				</form>,
			)

			const el = getSlot(container, 'hold-button')

			fireEvent.pointerDown(el, PRESS)

			await clock.advance(1000)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			expect(onSubmit).toHaveBeenCalledOnce()

			expect(onSubmit.mock.results[0]?.value).toBe(el)
		})

		it('starts no hold in a locked scope, and submits nothing', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const onHoldStart = vi.fn()

			const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault())

			const { container } = renderUI(
				<ControlScope locked>
					<form onSubmit={onSubmit}>
						<HoldButton type="submit" onHoldStart={onHoldStart} onHoldComplete={onHoldComplete}>
							Delete
						</HoldButton>
					</form>
				</ControlScope>,
			)

			const el = getSlot(container, 'hold-button')

			expect(el).toHaveAttribute('aria-disabled', 'true')

			fireEvent.pointerDown(el, PRESS)

			fireEvent.keyDown(el, { key: 'Enter' })

			await clock.advance(1000)

			expect(onHoldStart).not.toHaveBeenCalled()

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(onSubmit).not.toHaveBeenCalled()
		})

		it('cancels a hold when the scope locks, and holds again with lockable={false}', async ({
			clock,
		}) => {
			const onHoldComplete = vi.fn()

			const onHoldCancel = vi.fn()

			const { container, rerender } = renderUI(
				<ControlScope locked={false}>
					<HoldButton onHoldCancel={onHoldCancel} onHoldComplete={onHoldComplete}>
						Hold
					</HoldButton>
				</ControlScope>,
			)

			fireEvent.pointerDown(getSlot(container, 'hold-button'), PRESS)

			rerender(
				<ControlScope locked>
					<HoldButton onHoldCancel={onHoldCancel} onHoldComplete={onHoldComplete}>
						Hold
					</HoldButton>
				</ControlScope>,
			)

			await clock.advance(1000)

			expect(onHoldCancel).toHaveBeenCalledOnce()

			expect(onHoldComplete).not.toHaveBeenCalled()

			rerender(
				<ControlScope locked>
					<HoldButton lockable={false} onHoldComplete={onHoldComplete}>
						Hold
					</HoldButton>
				</ControlScope>,
			)

			fireEvent.pointerDown(getSlot(container, 'hold-button'), PRESS)

			await clock.advance(1000)

			expect(onHoldComplete).toHaveBeenCalledOnce()
		})

		it('resets the form when a reset hold completes', async ({ clock }) => {
			const { container } = renderUI(
				<form>
					<input aria-label="Name" defaultValue="a" />
					<HoldButton type="reset">Clear</HoldButton>
				</form>,
			)

			const input = present<HTMLInputElement>(container.querySelector('input'), 'name input')

			input.value = 'b'

			fireEvent.pointerDown(getSlot(container, 'hold-button'), PRESS)

			await clock.advance(1000)

			expect(input.value).toBe('a')
		})

		it('does not submit the form when a button hold completes', async ({ clock }) => {
			const onSubmit = vi.fn((event: FormEvent) => event.preventDefault())

			const { container } = renderUI(
				<form onSubmit={onSubmit}>
					<HoldButton>Hold</HoldButton>
				</form>,
			)

			fireEvent.pointerDown(getSlot(container, 'hold-button'), PRESS)

			await clock.advance(1000)

			expect(onSubmit).not.toHaveBeenCalled()
		})

		it('cancels an in-flight hold when disabled flips true mid-hold', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const onHoldCancel = vi.fn()

			const { rerender, el } = renderHold({ duration: 1000, onHoldComplete, onHoldCancel })

			fireEvent.pointerDown(el, PRESS)

			await clock.advance(500)

			rerender(
				<HoldButton
					duration={1000}
					disabled
					onHoldComplete={onHoldComplete}
					onHoldCancel={onHoldCancel}
				>
					Hold
				</HoldButton>,
			)

			await clock.advance(1000)

			expect(onHoldCancel).toHaveBeenCalledOnce()

			expect(onHoldComplete).not.toHaveBeenCalled()
		})

		it('does not fire onHoldComplete when released before duration elapses', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ duration: 1000, onHoldComplete })

			fireEvent.pointerDown(el, PRESS)

			await clock.advance(500)

			fireEvent.pointerUp(el)

			await clock.advance(1000)

			expect(onHoldComplete).not.toHaveBeenCalled()
		})

		// K4-C04: a hidden Activity cleans up the effects, which clears the
		// completion timer. The hold goes back to rest, so the next press holds.
		it('holds again on the first press after a hide mid-hold', async ({ clock }) => {
			const onHoldStart = vi.fn()

			const onHoldCancel = vi.fn()

			const onHoldComplete = vi.fn()

			const tree = (mode: 'visible' | 'hidden') => (
				<Activity mode={mode}>
					<HoldButton
						duration={1000}
						onHoldStart={onHoldStart}
						onHoldCancel={onHoldCancel}
						onHoldComplete={onHoldComplete}
					>
						Hold
					</HoldButton>
				</Activity>
			)

			const { container, rerender } = renderUI(tree('visible'))

			const el = getSlot(container, 'hold-button')

			fireEvent.pointerDown(el, PRESS)

			await clock.advance(500)

			rerender(tree('hidden'))

			rerender(tree('visible'))

			// The cleanup puts the fill back to rest.
			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			fireEvent.pointerDown(el, PRESS)

			expect(onHoldStart).toHaveBeenCalledTimes(2)

			await clock.advance(1000)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			// No callback runs at the cleanup.
			expect(onHoldCancel).not.toHaveBeenCalled()
		})
	})

	// The caller's handler runs first (CONVENTIONS.md §3.9). A caller
	// `preventDefault()` can keep a hold from starting, but never from ending: a
	// skipped cancel would leave the timer to fire `onHoldComplete` after release.
	describe('instruction', () => {
		it('describes the button with the hold instruction, after a caller description', () => {
			renderUI(
				<>
					<span id="note">Removes each rule</span>
					<HoldButton aria-describedby="note">Remove</HoldButton>
				</>,
			)

			const el = screen.getByRole('button', { name: 'Remove' })

			expect(el).toHaveAccessibleDescription('Removes each rule Press and hold to confirm')
		})
	})

	describe('activation from assistive technology', () => {
		onFakeClock()

		it('arms on a click with no press, and completes on a second such click', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			fireEvent.click(el)

			expect(onHoldComplete).not.toHaveBeenCalled()

			await expectAnnouncement('Activate again to confirm')

			expect(el).toHaveAccessibleDescription('Activate again to confirm')

			await clock.advance(1000)

			fireEvent.click(el)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		// A switch that scans can take a long time to come back to the button, so
		// no timer ends the confirm step (WCAG 2.2.1).
		it('stays armed with no time limit', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			fireEvent.click(el)

			await clock.advance(60_000)

			expect(el).toHaveAccessibleDescription('Activate again to confirm')

			fireEvent.click(el)

			expect(onHoldComplete).toHaveBeenCalledOnce()
		})

		it.for([
			['a blur', (el: HTMLElement) => fireEvent.blur(el)],
			[
				'a pointer press',
				(el: HTMLElement) => {
					fireEvent.pointerDown(el, PRESS)

					fireEvent.pointerUp(el)

					fireEvent.click(el)
				},
			],
		] as const)('disarms on %s', ([_, end]) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			fireEvent.click(el)

			end(el)

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')

			fireEvent.click(el)

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Activate again to confirm')
		})

		const pointerPress = (el: HTMLElement) => {
			fireEvent.pointerDown(el, PRESS)

			fireEvent.pointerUp(el)
		}

		const prevent = (event: { preventDefault: () => void }) => event.preventDefault()

		it.for([
			['a pointer press', {}, pointerPress],
			// A caller `preventDefault()` stops the hold, but the click still follows.
			['a caller-prevented pointer press', { onPointerDown: prevent }, pointerPress],
		] as const)('neither arms nor completes on the click that follows %s', ([_, props, press]) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ ...props, onHoldComplete })

			for (let i = 0; i < 3; i++) {
				press(el)

				fireEvent.click(el)
			}

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		it('marks each repeat of a held Enter as a press', () => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			fireEvent.keyDown(el, { key: 'Enter' })

			fireEvent.click(el)

			fireEvent.keyDown(el, { key: 'Enter', repeat: true })

			fireEvent.click(el)

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		it('submits the form on the confirm click of a submit button', () => {
			const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
				event.preventDefault()
			})

			const { container } = renderUI(
				<form onSubmit={onSubmit}>
					<HoldButton type="submit">Delete</HoldButton>
				</form>,
			)

			const el = getSlot(container, 'hold-button')

			fireEvent.click(el)

			expect(onSubmit).not.toHaveBeenCalled()

			fireEvent.click(el)

			expect(onSubmit).toHaveBeenCalledOnce()
		})
	})

	// A keyboard user who cannot hold a key gets the confirm step of assistive
	// technology. WCAG 2.1.1 forbids a specific timing for a keystroke.
	describe('activation by a quick key press', () => {
		onFakeClock()

		/** Presses and lets go of `key` before the hold completes, with the click of the key. */
		const quickPress = (el: HTMLElement, key: 'Enter' | ' ') => {
			fireEvent.keyDown(el, { key })

			// Enter clicks on keydown, and Space clicks on keyup.
			if (key === 'Enter') fireEvent.click(el)

			fireEvent.keyUp(el, { key })

			if (key === ' ') fireEvent.click(el)
		}

		it.for([
			['Enter', 'Enter'],
			['Space', ' '],
		] as const)('arms on a quick %s press, and completes on a second', async ([_, key]) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			quickPress(el, key)

			expect(onHoldComplete).not.toHaveBeenCalled()

			await expectAnnouncement('Activate again to confirm')

			expect(el).toHaveAccessibleDescription('Activate again to confirm')

			quickPress(el, key)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		it('completes a held key in one step, and its release arms nothing', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ duration: 500, onHoldComplete })

			fireEvent.keyDown(el, { key: ' ' })

			await clock.advance(500)

			fireEvent.keyUp(el, { key: ' ' })

			fireEvent.click(el)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		it('completes on the keydown of the second press, and starts no hold', () => {
			const onHoldStart = vi.fn()

			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldStart, onHoldComplete })

			quickPress(el, 'Enter')

			fireEvent.keyDown(el, { key: 'Enter' })

			fireEvent.click(el)

			fireEvent.keyDown(el, { key: 'Enter', repeat: true })

			fireEvent.click(el)

			expect(onHoldComplete).toHaveBeenCalledOnce()

			expect(onHoldStart).toHaveBeenCalledOnce()
		})

		it('stays armed with no time limit', async ({ clock }) => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			quickPress(el, 'Enter')

			await clock.advance(60_000)

			quickPress(el, 'Enter')

			expect(onHoldComplete).toHaveBeenCalledOnce()
		})

		it('only arms again on a quick press after a blur', () => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			quickPress(el, 'Enter')

			fireEvent.blur(el)

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')

			quickPress(el, 'Enter')

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Activate again to confirm')
		})

		it('arms nothing on a quick press that a caller keydown prevents', () => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({
				onHoldComplete,
				onKeyDown: (event) => event.preventDefault(),
			})

			for (let i = 0; i < 2; i++) {
				fireEvent.keyDown(el, { key: ' ' })

				fireEvent.keyUp(el, { key: ' ' })
			}

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')
		})

		it('submits the form once on the second quick press of a submit button', () => {
			const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
				event.preventDefault()
			})

			const { container } = renderUI(
				<form onSubmit={onSubmit}>
					<HoldButton type="submit">Delete</HoldButton>
				</form>,
			)

			const el = getSlot(container, 'hold-button')

			quickPress(el, 'Enter')

			expect(onSubmit).not.toHaveBeenCalled()

			quickPress(el, 'Enter')

			expect(onSubmit).toHaveBeenCalledOnce()
		})

		it('completes nothing on the second press when the scope locks after the arm', () => {
			const onHoldComplete = vi.fn()

			const tree = (locked: boolean) => (
				<ControlScope locked={locked}>
					<HoldButton onHoldComplete={onHoldComplete}>Hold</HoldButton>
				</ControlScope>
			)

			const { container, rerender } = renderUI(tree(false))

			const el = getSlot(container, 'hold-button')

			quickPress(el, 'Enter')

			rerender(tree(true))

			quickPress(el, 'Enter')

			expect(onHoldComplete).not.toHaveBeenCalled()
		})

		it('completes nothing when the button disables after the arm and keeps the focus', () => {
			const onHoldComplete = vi.fn()

			const { container, rerender } = renderUI(
				<HoldButton onHoldComplete={onHoldComplete}>Hold</HoldButton>,
			)

			const el = getSlot(container, 'hold-button')

			act(() => el.focus())

			quickPress(el, 'Enter')

			rerender(
				<HoldButton disabled onHoldComplete={onHoldComplete}>
					Hold
				</HoldButton>,
			)

			expect(document.activeElement).toBe(el)

			quickPress(el, 'Enter')

			expect(onHoldComplete).not.toHaveBeenCalled()

			// The disable ended the confirm step, so the next press arms again.
			rerender(<HoldButton onHoldComplete={onHoldComplete}>Hold</HoldButton>)

			quickPress(el, 'Enter')

			expect(onHoldComplete).not.toHaveBeenCalled()
		})

		it('shows the armed step with a full fill and a hint, and ends both on the second press', async () => {
			const { el } = renderHold()

			quickPress(el, 'Enter')

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 1 })

			const hint = await waitFor(() => present(bySlot(document.body, 'hold-button-hint'), 'hint'))

			expect(hint).toHaveTextContent('Press again to confirm')

			// The announcement and the description give the step to a screen reader.
			expect(hint).toHaveAttribute('aria-hidden', 'true')

			quickPress(el, 'Enter')

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			await waitFor(() => expect(bySlot(document.body, 'hold-button-hint')).toBeNull())
		})

		it('ends the armed fill and hint on a blur', async () => {
			const { el } = renderHold()

			quickPress(el, 'Enter')

			await waitFor(() => present(bySlot(document.body, 'hold-button-hint'), 'hint'))

			fireEvent.blur(el)

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			await waitFor(() => expect(bySlot(document.body, 'hold-button-hint')).toBeNull())
		})

		it('ends the armed fill and hint on Escape, and the next press arms again', async () => {
			const onHoldComplete = vi.fn()

			const { el } = renderHold({ onHoldComplete })

			quickPress(el, 'Enter')

			await waitFor(() => present(bySlot(document.body, 'hold-button-hint'), 'hint'))

			fireEvent.keyDown(el, { key: 'Escape' })

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			expect(el).toHaveAccessibleDescription('Press and hold to confirm')

			await waitFor(() => expect(bySlot(document.body, 'hold-button-hint')).toBeNull())

			quickPress(el, 'Enter')

			expect(onHoldComplete).not.toHaveBeenCalled()

			expect(el).toHaveAccessibleDescription('Activate again to confirm')
		})

		it('keeps the surface around it open on the Escape that ends the step', () => {
			const onDismiss = vi.fn()

			function Surface() {
				useEscapeLayer({ open: true, onDismiss })

				return <HoldButton>Hold</HoldButton>
			}

			const { container } = renderUI(<Surface />)

			const el = getSlot(container, 'hold-button')

			// With no step, the press goes on to the surface.
			fireEvent.keyDown(el, { key: 'Escape' })

			expect(onDismiss).toHaveBeenCalledOnce()

			quickPress(el, 'Enter')

			fireEvent.keyDown(el, { key: 'Escape' })

			expect(onDismiss).toHaveBeenCalledOnce()

			fireEvent.keyDown(el, { key: 'Escape' })

			expect(onDismiss).toHaveBeenCalledTimes(2)
		})

		it('ends the armed fill and hint when the scope locks', async () => {
			const tree = (locked: boolean) => (
				<ControlScope locked={locked}>
					<HoldButton>Hold</HoldButton>
				</ControlScope>
			)

			const { container, rerender } = renderUI(tree(false))

			const el = getSlot(container, 'hold-button')

			quickPress(el, 'Enter')

			await waitFor(() => present(bySlot(document.body, 'hold-button-hint'), 'hint'))

			rerender(tree(true))

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			await waitFor(() => expect(bySlot(document.body, 'hold-button-hint')).toBeNull())
		})

		it('loads the hint on the first arm, and not at mount', () => {
			// The files of the suite share the module, so the case reads it as not
			// loaded yet.
			vi.spyOn(holdButtonHint, 'read').mockReturnValue(null)

			const load = vi.spyOn(holdButtonHint, 'load').mockReturnValue(new Promise(noop))

			const { el } = renderHold()

			expect(load).not.toHaveBeenCalled()

			quickPress(el, 'Enter')

			expect(load).toHaveBeenCalled()
		})

		it('fills the armed step again when an Activity shows the button again', () => {
			const tree = (mode: 'visible' | 'hidden') => (
				<Activity mode={mode}>
					<HoldButton>Hold</HoldButton>
				</Activity>
			)

			const { container, rerender } = renderUI(tree('visible'))

			const el = getSlot(container, 'hold-button')

			quickPress(el, 'Enter')

			rerender(tree('hidden'))

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })

			rerender(tree('visible'))

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 1 })
		})

		it('grows the fill of a pointer hold from 0 when the step is armed', () => {
			const { el } = renderHold()

			quickPress(el, 'Enter')

			fireEvent.pointerDown(el, PRESS)

			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: [0, 1] })

			fireEvent.pointerUp(el, PRESS)

			// The hold resets the fill, and the end of the step does not move it again.
			expect(vi.mocked(animate).mock.lastCall?.[1]).toEqual({ scaleX: 0 })
		})
	})

	describe('hit area', () => {
		it('clips the fill in a wrapper, so the button does not clip its TouchTarget', () => {
			const { el } = renderHold()

			expect(el).not.toHaveClass('overflow-hidden')

			const fill = present(el.querySelector('[style]'), 'fill')

			expect(fill.parentElement).toHaveClass('overflow-hidden')
		})
	})

	describe('handler composition', () => {
		onFakeClock()

		it('runs the caller handler before the hold starts and before it cancels', () => {
			const calls: string[] = []

			const { el } = renderHold({
				onPointerDown: () => calls.push('pointerdown'),
				onPointerUp: () => calls.push('pointerup'),
				onKeyDown: () => calls.push('keydown'),
				onKeyUp: () => calls.push('keyup'),
				onHoldStart: () => calls.push('start'),
				onHoldCancel: () => calls.push('cancel'),
			})

			fireEvent.pointerDown(el, PRESS)

			fireEvent.pointerUp(el)

			fireEvent.keyDown(el, { key: ' ' })

			fireEvent.keyUp(el, { key: ' ' })

			expect(calls).toEqual([
				'pointerdown',
				'start',
				'pointerup',
				'cancel',
				'keydown',
				'start',
				'keyup',
				'cancel',
			])
		})

		it.for([
			['a pointer press', 'onPointerDown', (el: HTMLElement) => fireEvent.pointerDown(el, PRESS)],
			['a Space keydown', 'onKeyDown', (el: HTMLElement) => fireEvent.keyDown(el, { key: ' ' })],
		] as const)(
			'lets a caller preventDefault() on %s keep the hold from starting',
			async ([_, prop, press], { clock }) => {
				const onHoldStart = vi.fn()

				const onHoldComplete = vi.fn()

				const prevent = {
					[prop]: (event: { preventDefault: () => void }) => event.preventDefault(),
				}

				const { el } = renderHold({ duration: 500, onHoldStart, onHoldComplete, ...prevent })

				press(el)

				await clock.advance(600)

				expect(onHoldStart).not.toHaveBeenCalled()

				expect(onHoldComplete).not.toHaveBeenCalled()
			},
		)

		it.for([
			['onPointerUp', 'pointer', (el: HTMLElement) => fireEvent.pointerUp(el)],
			['onPointerCancel', 'pointer', (el: HTMLElement) => fireEvent.pointerCancel(el)],
			['onPointerLeave', 'pointer', (el: HTMLElement) => fireEvent.pointerLeave(el)],
			['onKeyUp', 'key', (el: HTMLElement) => fireEvent.keyUp(el, { key: ' ' })],
			['onBlur', 'key', (el: HTMLElement) => fireEvent.blur(el)],
		] as const)(
			'still cancels when the caller prevents %s',
			async ([prop, press, release], { clock }) => {
				const onHoldCancel = vi.fn()

				const onHoldComplete = vi.fn()

				const prevent = {
					[prop]: (event: { preventDefault: () => void }) => event.preventDefault(),
				}

				const { el } = renderHold({ duration: 500, onHoldCancel, onHoldComplete, ...prevent })

				if (press === 'pointer') fireEvent.pointerDown(el, PRESS)
				else fireEvent.keyDown(el, { key: ' ' })

				release(el)

				await clock.advance(600)

				expect(onHoldCancel).toHaveBeenCalledOnce()

				expect(onHoldComplete).not.toHaveBeenCalled()
			},
		)

		it.for([
			['onKeyUp', (el: HTMLElement) => fireEvent.keyUp(el, { key: ' ' })],
			['onBlur', (el: HTMLElement) => fireEvent.blur(el)],
		] as const)(
			'clears the held key when the caller prevents %s',
			async ([prop, release], { clock }) => {
				const onHoldComplete = vi.fn()

				const prevent = {
					[prop]: (event: { preventDefault: () => void }) => event.preventDefault(),
				}

				const { el } = renderHold({ duration: 500, onHoldComplete, ...prevent })

				fireEvent.keyDown(el, { key: ' ' })

				release(el)

				// A quick release arms the confirm step, and a pointer press ends the
				// arm, so the Enter below starts a hold.
				fireEvent.pointerDown(el, PRESS)

				fireEvent.pointerUp(el)

				// A stale Space would make the Enter release below cancel nothing.
				fireEvent.keyDown(el, { key: 'Enter' })

				fireEvent.keyUp(el, { key: 'Enter' })

				await clock.advance(600)

				expect(onHoldComplete).not.toHaveBeenCalled()
			},
		)
	})
})
