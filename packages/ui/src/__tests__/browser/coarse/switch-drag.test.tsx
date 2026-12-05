import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { Switch, SwitchChoice } from '../../../components/switch'
import { frames, getSlot, renderUI, screen } from '../../helpers'

/**
 * A swipe of a Switch and of a SwitchChoice with a finger. The switch keeps only the pans along
 * the block axis (`hannou.drag.horizontal`), so the browser leaves a sideways swipe anywhere on
 * it to the drag, the thumb included, and the release sets the stop nearest to the thumb. A tap still toggles. A swipe
 * along the block axis is the page's scroll, and in a box that scrolls sideways, a swipe that
 * starts off the thumb is the scroll of that box, so each sets nothing. The mouse half is in `browser/switch-drag.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and can cancel the pointer or skip the click of a tap.
 */
describe('Switch thumb swipe with a finger (real browser)', () => {
	const SWITCH = '[data-slot="control"]'

	const TRACK = '[data-slot="switch-choice-track"]'

	/**
	 * Counts the clicks of a pointer on the page (`detail` above 0). The browser sends the click
	 * of a tap in a task after the touch end, so a case waits for it, not for a count of frames.
	 * The click of the drop of a drag is a script click, with `detail` 0, and does not count.
	 */
	function countPointerClicks() {
		const count = { clicks: 0 }

		const onClick = (event: MouseEvent) => {
			if (event.detail > 0) count.clicks += 1
		}

		window.addEventListener('click', onClick, { capture: true })

		onTestFinished(() => window.removeEventListener('click', onClick, { capture: true }))

		return count
	}

	it('turns a switch on with a swipe toward the end, and off with a swipe back', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" onChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		await commands.swipeTouch(SWITCH, { x: 0.25, y: 0.5 }, [
			{ x: 0.5, y: 0.5 },
			{ x: 0.8, y: 0.5 },
		])

		await frames()

		expect(input.checked).toBe(true)

		await commands.swipeTouch(SWITCH, { x: 0.75, y: 0.5 }, [
			{ x: 0.5, y: 0.5 },
			{ x: 0.2, y: 0.5 },
		])

		await frames()

		expect(input.checked).toBe(false)

		expect(onChange).toHaveBeenCalledTimes(2)
	})

	it('still toggles on a tap', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const count = countPointerClicks()

		await commands.tapPointer(SWITCH)

		await expect.poll(() => count.clicks).toBeGreaterThan(0)

		expect(input.checked).toBe(true)
	})

	it('keeps the end of a short drag that the browser still counts as a tap', async () => {
		// The drag starts past the slop of a tap, but the browser sends the click
		// of a tap for a move of up to about 15 px. The drop has moved the grip,
		// so that click goes to the element now under the finger, in the switch.
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const width = container.querySelector(SWITCH)?.getBoundingClientRect().width ?? 0

		const count = countPointerClicks()

		await commands.swipeTouch(SWITCH, { x: 0.25, y: 0.5 }, [
			{ x: 0.25 + 6 / width, y: 0.5 },
			{ x: 0.25 + 12 / width, y: 0.5 },
		])

		await expect.poll(() => count.clicks).toBeGreaterThan(0)

		expect(input.checked).toBe(true)
	})

	it('turns a switch on with a swipe that starts off the thumb', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		await commands.swipeTouch(SWITCH, { x: 0.75, y: 0.5 }, [
			{ x: 0.9, y: 0.5 },
			{ x: 1.1, y: 0.5 },
			{ x: 1.3, y: 0.5 },
		])

		await frames()

		expect(getSlot<HTMLInputElement>(container, 'switch').checked).toBe(true)
	})

	it('sets nothing on a swipe along the block axis', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" onChange={onChange} />)

		await commands.swipeTouch(SWITCH, { x: 0.25, y: 0.5 }, [
			{ x: 0.3, y: 2 },
			{ x: 0.3, y: 4 },
		])

		await frames()

		expect(getSlot<HTMLInputElement>(container, 'switch').checked).toBe(false)

		expect(onChange).not.toHaveBeenCalled()
	})

	it('scrolls the box around the switch on a vertical swipe that starts on the thumb', async () => {
		const onChange = vi.fn()

		renderUI(
			<div data-testid="scroller" className="h-40 overflow-y-auto">
				<div className="h-[600px] p-4">
					<Switch aria-label="Notify" onChange={onChange} />
				</div>
			</div>,
		)

		const scroller = screen.getByTestId('scroller')

		// The finger lands on the thumb, at the inline start, and swipes up.
		await commands.swipeTouch(SWITCH, { x: 0.25, y: 0.5 }, [
			{ x: 0.25, y: -1 },
			{ x: 0.25, y: -3 },
			{ x: 0.25, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(onChange).not.toHaveBeenCalled()
	})

	it('keeps dragging a swipe that starts sideways and then turns along the block axis', async () => {
		const { container } = renderUI(
			<div className="h-40 overflow-y-auto">
				<div className="h-[600px] p-4">
					<Switch aria-label="Notify" />
				</div>
			</div>,
		)

		await commands.swipeTouch(SWITCH, { x: 0.25, y: 0.5 }, [
			{ x: 0.5, y: 0.5 },
			{ x: 0.7, y: 0.6 },
			{ x: 0.8, y: 2 },
			{ x: 0.85, y: 4 },
		])

		await frames()

		expect(getSlot<HTMLInputElement>(container, 'switch').checked).toBe(true)
	})

	it('leaves a sideways swipe that starts off the thumb to the box that scrolls around the switch', async () => {
		const onChange = vi.fn()

		renderUI(
			<div data-testid="scroller" className="w-40 overflow-x-auto">
				<div className="flex w-[600px] items-center gap-4 p-4">
					<Switch aria-label="Notify" onChange={onChange} />
				</div>
			</div>,
		)

		const scroller = screen.getByTestId('scroller')

		// The finger lands on the empty end stop, and swipes toward the inline start.
		await commands.swipeTouch(SWITCH, { x: 0.75, y: 0.5 }, [
			{ x: 0, y: 0.5 },
			{ x: -1, y: 0.5 },
			{ x: -2, y: 0.5 },
		])

		await expect.poll(() => scroller.scrollLeft).toBeGreaterThan(0)

		expect(onChange).not.toHaveBeenCalled()
	})

	it('swipes a three-way switch from off to either option, and across from one option to the other', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<SwitchChoice
				aria-label="Freight"
				options={[
					{ value: 'ltl', label: 'LTL' },
					{ value: 'tl', label: 'TL' },
				]}
				onValueChange={onValueChange}
			/>,
		)

		await commands.swipeTouch(TRACK, { x: 0.5, y: 0.5 }, [
			{ x: 0.7, y: 0.5 },
			{ x: 0.85, y: 0.5 },
		])

		await frames()

		expect(onValueChange).toHaveBeenLastCalledWith('tl')

		await commands.swipeTouch(TRACK, { x: 0.85, y: 0.5 }, [
			{ x: 0.5, y: 0.5 },
			{ x: 0.15, y: 0.5 },
		])

		await frames()

		expect(onValueChange).toHaveBeenLastCalledWith('ltl')

		await commands.swipeTouch(TRACK, { x: 0.15, y: 0.5 }, [
			{ x: 0.3, y: 0.5 },
			{ x: 0.5, y: 0.5 },
		])

		await frames()

		expect(onValueChange).toHaveBeenLastCalledWith(null)

		expect(onValueChange).toHaveBeenCalledTimes(3)
	})
})
