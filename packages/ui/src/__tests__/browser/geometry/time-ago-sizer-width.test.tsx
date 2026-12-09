import { describe, expect, it } from 'vitest'
import { TimeAgo } from '../../../components/time-ago'
import { formatTimeAgoText } from '../../../server/time-ago-text'
import { attach, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { serverMarkup } from '../../helpers/hydrate'

/**
 * A TimeAgo with a text of the server stacks the texts of its sizer and its
 * text in one grid cell. Its width is then the width of the widest text, and
 * not the sum of the texts. The text that the clock of the reader writes after
 * the mount is one of the texts of the sizer, so the width does not change.
 */
const MINUTE = 60_000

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
})
