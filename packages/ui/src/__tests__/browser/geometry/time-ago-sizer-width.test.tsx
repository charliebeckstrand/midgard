import { describe, expect, it } from 'vitest'
import { TimeAgo } from '../../../components/time-ago'
import { formatTimeAgo, sizerAges } from '../../../components/time-ago/time-ago-units'
import { formatTimeAgoText } from '../../../server/time-ago-text'
import { attach, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { serverMarkup } from '../../helpers/hydrate'

/**
 * A TimeAgo with a text of the server stacks the texts of its sizer and its
 * text in one grid cell. Its width is then the width of the widest text, and
 * not the sum of the texts. The text that the clock of the reader writes after
 * the mount has the width of one of the texts of the sizer, so the width does
 * not change.
 */
const SECOND = 1000

const MINUTE = 60 * SECOND

const HOUR = 60 * MINUTE

const DAY = 24 * HOUR

function widths(time: Element) {
	const sizers = [...time.querySelectorAll(':scope > span[aria-hidden="true"]')]

	return {
		time: time.getBoundingClientRect().width,
		widest: Math.max(...sizers.map((sizer) => sizer.getBoundingClientRect().width)),
	}
}

describe('sizer of a TimeAgo (real browser)', () => {
	it('takes the width of the widest text, in the server markup and after the mount', () => {
		const value = formatTimeAgoText(Date.now() - 5 * MINUTE, { locale: 'en-US' })

		if (value === null) throw new Error('expected a text')

		const element = <TimeAgo value={value} locale="en-US" />

		const server = attach(serverMarkup(element)).querySelector('[data-slot="time-ago"]')

		if (server === null) throw new Error('expected a time')

		const before = widths(server)

		expect(before.time).toBeNear(before.widest, HALF_PIXEL)

		const mounted = renderUI(element).container.querySelector('[data-slot="time-ago"]')

		if (mounted === null) throw new Error('expected a time')

		expect(mounted.getBoundingClientRect().width).toBeNear(before.time, HALF_PIXEL)
	})

	it.each([
		['0 s', 0],
		['5 s', 5 * SECOND],
		['5 min', 5 * MINUTE],
		['2 h', 2 * HOUR],
		['3 d', 3 * DAY],
		['40 d', 40 * DAY],
	])('keeps its width at each text that the clock can write next, at an age of %s', (_, age) => {
		const value = formatTimeAgoText(Date.now() - age, { locale: 'en-US' })

		if (value === null) throw new Error('expected a text')

		const time = attach(serverMarkup(<TimeAgo value={value} locale="en-US" />)).querySelector(
			'[data-slot="time-ago"]',
		)

		const text = time?.querySelector(':scope > span:not([aria-hidden])')

		if (!time || !text) throw new Error('expected a time and its text')

		const width = time.getBoundingClientRect().width

		// Each text of the unit of the age and of the next unit, such as each
		// count of the clock as it ticks.
		for (const next of sizerAges(-age)) {
			text.textContent = formatTimeAgo('en-US', next)

			expect(time.getBoundingClientRect().width).toBeNear(width, HALF_PIXEL)
		}
	})
})
