import { describe, expect, it } from 'vitest'
import { Switch, SwitchChoice } from '../../components/switch'
import { getSlot, renderUI } from '../helpers'

/**
 * The colors of a three-way switch at each position. The track and the thumb take the colors of an
 * off Switch in the middle, and the colors of a checked Switch at an option. The file runs in the
 * real browser, because jsdom loads no stylesheet.
 */
describe('SwitchChoice colors (real browser)', () => {
	/** The fill of a part, and its ring and shadow. Each thumb is white, so only its ring and shadow show the state. */
	function paint(container: HTMLElement, slot: string) {
		const { backgroundColor, boxShadow } = getComputedStyle(getSlot(container, slot))

		return { backgroundColor, boxShadow }
	}

	function switchColors(checked: boolean) {
		const { container } = renderUI(
			<Switch aria-label="Notifications" checked={checked} onChange={() => {}} />,
		)

		return { track: paint(container, 'control'), thumb: paint(container, 'switch-thumb') }
	}

	it.each([
		{ value: 'ltl', checked: true },
		{ value: null, checked: false },
		{ value: 'tl', checked: true },
	] as const)('paints $value as a Switch with checked $checked', ({ value, checked }) => {
		const { container } = renderUI(
			<SwitchChoice
				aria-label="Freight"
				options={[
					{ value: 'ltl', label: 'LTL' },
					{ value: 'tl', label: 'TL' },
				]}
				value={value}
			/>,
		)

		expect({
			track: paint(container, 'switch-choice-track'),
			thumb: paint(container, 'switch-choice-thumb'),
		}).toEqual(switchColors(checked))
	})

	it('paints the track and the thumb of a checked Switch apart from an off one (control)', () => {
		const on = switchColors(true)

		const off = switchColors(false)

		expect(on.track).not.toEqual(off.track)

		expect(on.thumb).not.toEqual(off.thumb)
	})
})
