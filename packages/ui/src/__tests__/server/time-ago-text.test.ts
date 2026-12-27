// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { formatTimeAgoText } from '../../server/time-ago-text'

// A server writes the relative text and the texts that hold its width, so the
// first paint of a TimeAgo has its final width (CONVENTIONS §3.13).

const NOW = Date.UTC(2026, 3, 29, 12)

const MINUTE = 60_000

const DAY = 24 * 60 * MINUTE

/** The texts of a sizer with each digit as `0`: one for each width, under tabular figures. */
function widths(at: number) {
	return formatTimeAgoText(at, { now: NOW })?.sizer.map((text) => text.replace(/\d/g, '0'))
}

describe('formatTimeAgoText', () => {
	it('writes the text at the clock of the server, in the source locale', () => {
		expect(formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW })).toMatchObject({
			at: new Date(NOW - 5 * MINUTE).toISOString(),
			locale: 'en',
			text: '5 minutes ago',
		})
	})

	it('holds one text of each width of the unit and of the next coarser unit of a past age', () => {
		expect(formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW })?.sizer).toEqual([
			'5 minutes ago',
			'1 minute ago',
			'10 minutes ago',
			'1 hour ago',
			'2 hours ago',
			'10 hours ago',
		])
	})

	it('holds one text of each width of the next finer unit of a future age', () => {
		const sizer = widths(NOW + 5 * MINUTE)

		expect(sizer).toEqual(expect.arrayContaining(['in 00 minutes', 'in 00 seconds', 'in 0 second']))

		expect(sizer).not.toContain('in 00 hours')
	})

	it('holds the texts of both signs at an age that rounds to zero', () => {
		const sizer = widths(NOW)

		expect(sizer).toEqual(
			expect.arrayContaining(['now', '00 seconds ago', 'in 00 seconds', '00 minutes ago']),
		)

		expect(sizer).toHaveLength(new Set(sizer).size)
	})

	it('holds the texts of both signs for a future age of seconds', () => {
		expect(widths(NOW + 2000)).toEqual(expect.arrayContaining(['in 00 seconds', '00 seconds ago']))
	})

	it('rounds half a unit in the past toward now', () => {
		expect(formatTimeAgoText(NOW - 2.5 * MINUTE, { now: NOW })?.text).toBe('2 minutes ago')

		expect(formatTimeAgoText(NOW - 500, { now: NOW })?.text).toBe('now')
	})

	it.each([
		['1 day ago', -32 * 60 * MINUTE],
		['in 1 day', 32 * 60 * MINUTE],
		['1 week ago', -7 * DAY],
		['1 month ago', -26 * DAY],
		['1 year ago', -365 * DAY],
	])('writes the count and not the name of a calendar unit: %s', (text, age) => {
		const written = formatTimeAgoText(NOW + age, { now: NOW })

		expect(written?.text).toBe(text)

		expect(written?.sizer.join()).not.toMatch(/yesterday|tomorrow|last|next/)
	})

	it('writes the count in a locale that also names the day before yesterday', () => {
		expect(formatTimeAgoText(NOW - 2 * DAY, { now: NOW, locale: 'de' })?.text).toBe('vor 2 Tagen')
	})

	it('holds each year with as many digits as the count', () => {
		const sizer = widths(NOW - 3 * 365 * 24 * 60 * MINUTE)

		expect(sizer).toEqual(expect.arrayContaining(['0 years ago']))

		expect(sizer).not.toContain('00 years ago')
	})

	it('writes each text with formatValue, from the age', () => {
		const formatValue = vi.fn(
			(diffMs: number, _now: Date, _then: Date) => `${Math.round(diffMs / MINUTE)}m`,
		)

		const text = formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW, formatValue })

		expect(text?.text).toBe('-5m')

		expect(text?.sizer).toEqual(['-5m', '-10m', '-120m', '-1020m'])

		for (const [diffMs, now, then] of formatValue.mock.calls) {
			expect(then.getTime() - now.getTime()).toBe(diffMs)
		}
	})

	it('gives null for an instant that does not parse', () => {
		expect(formatTimeAgoText('not-a-date', { now: NOW })).toBeNull()
	})
})
