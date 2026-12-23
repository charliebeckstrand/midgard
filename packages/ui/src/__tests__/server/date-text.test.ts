// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { formatDateText } from '../../server/date-text'

// A server writes the text of a date one time, in a set zone, so the browser
// shows that text and does not write it again (CONVENTIONS §3.13).

const POLLS = '2026-11-04T01:00:00Z'

describe('formatDateText', () => {
	it('writes an instant in the zone of the format, in the source locale', () => {
		expect(
			formatDateText(POLLS, {
				dateStyle: 'medium',
				timeStyle: 'short',
				timeZone: 'America/Chicago',
			}),
		).toEqual({
			at: '2026-11-04T01:00:00.000Z',
			locale: 'en',
			text: expect.stringMatching(/^Nov 3, 2026.*7:00\sPM$/),
		})
	})

	it('writes a span with the text of formatRange, and its start and its end', () => {
		expect(
			formatDateText(['2026-09-25', '2026-09-28'], { dateStyle: 'medium', timeZone: 'UTC' }),
		).toEqual({
			at: '2026-09-25T00:00:00.000Z',
			to: '2026-09-28T00:00:00.000Z',
			locale: 'en',
			text: expect.stringMatching(/^Sep 25\s–\s28, 2026$/),
		})
	})

	it('writes in the locale that the caller gives, and records its canonical tag', () => {
		expect(formatDateText(POLLS, { dateStyle: 'long', timeZone: 'UTC' }, 'es-mx')).toMatchObject({
			locale: 'es-MX',
			text: '4 de noviembre de 2026',
		})
	})

	it('gives null for an instant that does not parse', () => {
		expect(formatDateText('not a date', { timeZone: 'UTC' })).toBeNull()

		expect(formatDateText(['2026-09-25', 'not a date'], { timeZone: 'UTC' })).toBeNull()
	})

	it('makes one formatter for the dates of one format and locale', () => {
		const made = vi.spyOn(Intl, 'DateTimeFormat')

		// No other test uses this zone, so no formatter is there yet.
		const format = { dateStyle: 'medium', timeZone: 'Asia/Tokyo' } as const

		const texts = ['2026-01-01', '2026-01-02'].map((day) => formatDateText(day, format)?.text)

		expect(texts).toEqual(['Jan 1, 2026', 'Jan 2, 2026'])

		expect(made).toHaveBeenCalledTimes(1)

		expect(formatDateText('2026-01-01', format, 'es-MX')?.text).toBe('1 ene 2026')

		expect(made).toHaveBeenCalledTimes(2)

		made.mockRestore()
	})
})
