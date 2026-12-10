// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { formatTimeAgoText } from '../../server/time-ago-text'

// A server writes the relative text and the texts that hold its width, so the
// first paint of a TimeAgo has its final width (CONVENTIONS §3.13).

const NOW = Date.UTC(2026, 3, 29, 12)

const MINUTE = 60_000

describe('formatTimeAgoText', () => {
	it('writes the text at the clock of the server, in the source locale', () => {
		expect(formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW })).toMatchObject({
			at: new Date(NOW - 5 * MINUTE).toISOString(),
			locale: 'en',
			text: '5 minutes ago',
		})
	})

	it('holds each text of the unit and of the next coarser unit of a past age', () => {
		const sizer = formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW })?.sizer

		expect(sizer).toEqual(
			expect.arrayContaining(['1 minute ago', '59 minutes ago', '23 hours ago']),
		)

		expect(sizer).not.toContain('59 seconds ago')
	})

	it('holds each text of the next finer unit of a future age', () => {
		const sizer = formatTimeAgoText(NOW + 5 * MINUTE, { now: NOW })?.sizer

		expect(sizer).toEqual(expect.arrayContaining(['in 59 minutes', 'in 59 seconds']))

		expect(sizer).not.toContain('in 23 hours')
	})

	it('holds the texts of both signs at an age that rounds to zero', () => {
		const sizer = formatTimeAgoText(NOW, { now: NOW })?.sizer

		expect(sizer).toEqual(expect.arrayContaining(['now', '59 seconds ago', 'in 59 seconds']))
	})

	it('holds the texts of both signs for a future age of seconds', () => {
		const sizer = formatTimeAgoText(NOW + 2000, { now: NOW })?.sizer

		expect(sizer).toEqual(expect.arrayContaining(['in 59 seconds', '59 seconds ago']))
	})

	it('rounds half a unit in the past toward now', () => {
		expect(formatTimeAgoText(NOW - 2.5 * MINUTE, { now: NOW })?.text).toBe('2 minutes ago')

		expect(formatTimeAgoText(NOW - 500, { now: NOW })?.text).toBe('now')
	})

	it('holds each year with as many digits as the count', () => {
		const sizer = formatTimeAgoText(NOW - 3 * 365 * 24 * 60 * MINUTE, { now: NOW })?.sizer

		expect(sizer).toEqual(expect.arrayContaining(['9 years ago']))

		expect(sizer).not.toContain('10 years ago')
	})

	it('writes each text with formatValue, from the age', () => {
		const formatValue = vi.fn(
			(diffMs: number, _now: Date, _then: Date) => `${Math.round(diffMs / MINUTE)}m`,
		)

		const text = formatTimeAgoText(NOW - 5 * MINUTE, { now: NOW, formatValue })

		expect(text?.text).toBe('-5m')

		expect(text?.sizer).toContain('-59m')

		for (const [diffMs, now, then] of formatValue.mock.calls) {
			expect(then.getTime() - now.getTime()).toBe(diffMs)
		}
	})

	it('gives null for an instant that does not parse', () => {
		expect(formatTimeAgoText('not-a-date', { now: NOW })).toBeNull()
	})
})
