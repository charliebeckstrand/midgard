import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { Switch, SwitchChoice } from '../../../components/switch'
import { frames, getSlot, renderUI } from '../../helpers'

/**
 * A swipe of the thumb of a Switch and of a SwitchChoice with a finger. The track takes a swipe
 * across it (`touch-action: pan-y`), so the browser does not take the touch, and the release
 * sets the stop nearest to the thumb. A tap still toggles. A swipe along the block axis is the
 * page's scroll, so it sets nothing. The mouse half is in `browser/switch-drag.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and can cancel the pointer or skip the click of a tap.
 */
describe('Switch thumb swipe with a finger (real browser)', () => {
	const SWITCH = '[data-slot="control"]'

	const TRACK = '[data-slot="switch-choice-track"]'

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

		await commands.tapPointer(SWITCH)

		await frames()

		expect(input.checked).toBe(true)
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
