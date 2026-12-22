// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	editDateText,
	formatDateValue,
	maskDateText,
	padDateText,
	parseDateText,
} from '../../components/date-input/date-input-utilities'

describe('maskDateText', () => {
	it.for([
		['keeps a single ambiguous month digit open', 'MM/DD/YYYY', '1', '1'],
		['closes a complete month with the separator', 'MM/DD/YYYY', '12', '12/'],
		['pads and closes a month digit that cannot start a two-digit month', 'MM/DD/YYYY', '2', '02/'],
		['carries the overflowing digit into the day', 'MM/DD/YYYY', '13', '01/3'],
		['pads a short month closed by a typed separator', 'MM/DD/YYYY', '1/', '01/'],
		['masks a fully separator-typed date', 'MM/DD/YYYY', '1/5/2026', '01/05/2026'],
		['masks an unseparated digit run with overflow padding', 'MM/DD/YYYY', '152026', '01/05/2026'],
		['masks an unseparated digit run without overflow', 'MM/DD/YYYY', '12252026', '12/25/2026'],
		['pads and closes a day digit above 3', 'MM/DD/YYYY', '124', '12/04/'],
		['carries a day overflow into the year', 'MM/DD/YYYY', '1235', '12/03/5'],
		['drops a second zero in the month', 'MM/DD/YYYY', '00', '0'],
		['ignores a separator after a zero-only segment', 'MM/DD/YYYY', '0/', '0'],
		['ignores non-digit noise', 'MM/DD/YYYY', '12a25b2026', '12/25/2026'],
		['ignores digits past a complete date', 'MM/DD/YYYY', '12/25/20269', '12/25/2026'],
		['returns empty for empty input', 'MM/DD/YYYY', '', ''],
		['closes a complete day with the separator', 'DD/MM/YYYY', '31', '31/'],
		['carries a day overflow into the month, which pads in turn', 'DD/MM/YYYY', '32', '03/02/'],
		['pads and closes a day digit above 3', 'DD/MM/YYYY', '4', '04/'],
		['masks a fully separator-typed date', 'DD/MM/YYYY', '5/1/2026', '05/01/2026'],
		['closes a complete year with the separator', 'YYYY-MM-DD', '2026', '2026-'],
		['does not close a partial year on a typed separator', 'YYYY-MM-DD', '26-', '26'],
		['masks an unseparated digit run with overflow padding', 'YYYY-MM-DD', '2026152', '2026-01-05'],
		['masks a fully separator-typed date', 'YYYY-MM-DD', '2026-1-5', '2026-01-05'],
		['reads an ISO date month first', 'MM/DD/YYYY', '2026-01-05', '01/05/2026'],
		['reads an ISO date day first', 'DD/MM/YYYY', ' 2026-01-05 ', '05/01/2026'],
		['keeps the parts of an impossible ISO date', 'MM/DD/YYYY', '2026-13-05', '13/05/2026'],
		['keeps the separator of an ISO date', 'YYYY-MM-DD', '2026-01-05', '2026-01-05'],
		['masks an ISO date with a digit past its end', 'MM/DD/YYYY', '2026-01-051', '02/02/6010'],
		['masks hyphenated digits with a short year', 'MM/DD/YYYY', '26-01-05', '02/06/0105'],
	] as const)('%s (%s)', ([, format, typed, masked]) => {
		expect(maskDateText(typed, format)).toBe(masked)
	})
})

describe('editDateText', () => {
	// `|` is the caret, before and after the edit.
	it.for([
		['keeps a short month open', 'MM/DD/YYYY', '12/25/2026', '1|/25/2026', '1|/25/2026'],
		['fills an open month', 'MM/DD/YYYY', '1/25/2026', '11|/25/2026', '11|/25/2026'],
		['keeps an emptied month open', 'MM/DD/YYYY', '1/25/2026', '|/25/2026', '|/25/2026'],
		['keeps a short day open', 'DD/MM/YYYY', '25/12/2026', '25/1|/2026', '25/1|/2026'],
		['keeps a short leading year open', 'YYYY-MM-DD', '2026-12-25', '202|-12-25', '202|-12-25'],
		[
			'writes over the next digit of a full month',
			'MM/DD/YYYY',
			'12/25/2026',
			'10|2/25/2026',
			'10|/25/2026',
		],
		['takes no digit past a full month', 'MM/DD/YYYY', '12/25/2026', '123|/25/2026', '12|/25/2026'],
		['drops a letter', 'MM/DD/YYYY', '12/25/2026', '1a|2/25/2026', '1|2/25/2026'],
		['steps before a deleted separator', 'MM/DD/YYYY', '1/25/2026', '1|25/2026', '1|/25/2026'],
		['steps past a typed separator', 'MM/DD/YYYY', '1/25/2026', '1/|/25/2026', '1/|25/2026'],
		[
			'steps past the month from inside it',
			'MM/DD/YYYY',
			'12/25/2026',
			'1/|2/25/2026',
			'12/|25/2026',
		],
		[
			'ignores a separator at the start of a segment',
			'MM/DD/YYYY',
			'12/25/2026',
			'12//|25/2026',
			'12/|25/2026',
		],
		[
			'ignores a separator inside the last segment',
			'MM/DD/YYYY',
			'12/25/2026',
			'12/25/20/|26',
			'12/25/20|26',
		],
		['types the end after an open month', 'MM/DD/YYYY', '/25/202', '/25/2026|', '/25/2026|'],
		['masks the last segment after an open month', 'MM/DD/YYYY', '1/2', '1/25|', '1/25/|'],
		['deletes at the end after an open month', 'MM/DD/YYYY', '1/25/2026', '1/25/202|', '1/25/202|'],
		['deletes a digit with a trailing separator', 'MM/DD/YYYY', '1/25/', '1/25|', '1/2|'],
		[
			'reads an ISO paste over the text',
			'MM/DD/YYYY',
			'12/25/2026',
			' 2027-01-05 |',
			'01/05/2027|',
		],
		['keeps the month before an ISO paste', 'MM/DD/YYYY', '12/', '12/2026-01-05|', '12/20/2601|'],
		['masks a paste over the full text', 'MM/DD/YYYY', '12/25/2026', '1/5/2027|', '01/05/2027|'],
		['deletes the month with its separator', 'MM/DD/YYYY', '12/25/2026', '|25/2026', '|/25/2026'],
		['types a separator over the month', 'MM/DD/YYYY', '12/25/2026', '/|/25/2026', '|/25/2026'],
		['types a digit over the month and the day', 'MM/DD/YYYY', '12/25/2026', '0|/2026', '0|//2026'],
		['deletes the end after an emptied month', 'MM/DD/YYYY', '/25/2026', '/2|', '/2|'],
		[
			'drops the day of a paste over the month',
			'MM/DD/YYYY',
			'12/25/2026',
			'1/5|/25/2026',
			'01|/25/2026',
		],
		[
			'fills the month and the day from a paste over both',
			'MM/DD/YYYY',
			'12/25/2026',
			'0105|/2026',
			'01/05|/2026',
		],
		['reads the separator of a paste', 'MM/DD/YYYY', '12/25/2026', '1-5|/2026', '01/05|/2026'],
		[
			'keeps the caret in the segment after an empty one',
			'MM/DD/YYYY',
			'/25/2026',
			'/|5/2026',
			'/|5/2026',
		],
		['steps before the first of two trailing separators', 'MM/DD/YYYY', '12//', '12|/', '12|//'],
	] as const)('%s', ([, format, held, edited, result]) => {
		const [before = '', after = ''] = edited.split('|')

		const { text, caret } = editDateText(
			{ held, raw: before + after, cursor: before.length, forward: false },
			format,
		)

		expect(`${text.slice(0, caret)}|${text.slice(caret)}`).toBe(result)
	})

	it('leaves each digit in its segment for a delete of each range before the end', () => {
		const held = '12/25/2026'

		for (let start = 0; start < held.length; start++) {
			for (let end = start + 1; end < held.length; end++) {
				// The digits that stay, each in the place of its segment.
				const kept = held.replace(/\d/g, (digit, at) => (at >= start && at < end ? '' : digit))

				const { text, caret } = editDateText(
					{ held, raw: held.slice(0, start) + held.slice(end), cursor: start, forward: false },
					'MM/DD/YYYY',
				)

				expect([text, caret]).toEqual([kept, start])
			}
		}
	})

	it('changes no segment that a paste over a range does not replace', () => {
		const held = '12/25/2026'

		const parts = held.split('/')

		const segmentAt = (offset: number) => held.slice(0, offset).split('/').length - 1

		for (const pasted of [
			'3',
			'/',
			'1/5',
			'0105',
			'1-5',
			'1/',
			'25/2',
			'01/05/2027',
			'2027-01-05',
			'a',
		]) {
			for (let start = 0; start < held.length; start++) {
				for (let end = start; end < held.length; end++) {
					const raw = held.slice(0, start) + pasted + held.slice(end)

					const { text } = editDateText(
						{ held, raw, cursor: start + pasted.length, forward: false },
						'MM/DD/YYYY',
					)

					const kept = (index: number) => index < segmentAt(start) || index > segmentAt(end)

					const outside = (all: string[]) => all.filter((_, index) => kept(index))

					expect(text.split('/')).toHaveLength(3)

					expect(outside(text.split('/')), raw).toEqual(outside(parts))
				}
			}
		}
	})

	it('steps past a trailing separator that a forward delete removes', () => {
		expect(
			editDateText({ held: '12/', raw: '12', cursor: 2, forward: true }, 'MM/DD/YYYY'),
		).toEqual({ text: '12/', caret: 3 })
	})

	it('steps past a separator that a forward delete removes', () => {
		expect(
			editDateText(
				{ held: '12/25/2026', raw: '1225/2026', cursor: 2, forward: true },
				'MM/DD/YYYY',
			),
		).toEqual({ text: '12/25/2026', caret: 3 })
	})
})

describe('padDateText', () => {
	it.for([
		['pads a short month and day', '1/5/2026', '01/05/2026'],
		['keeps a zero-only segment', '0/5/2026', '0/05/2026'],
		['keeps an empty segment', '/25/2026', '/25/2026'],
		['keeps a text with a segment missing', '06/1', '06/1'],
	] as const)('%s', ([, text, padded]) => {
		expect(padDateText(text, 'MM/DD/YYYY')).toBe(padded)
	})
})

describe('parseDateText', () => {
	it('parses a complete date at local midnight', () => {
		const parsed = parseDateText('06/15/2026', 'MM/DD/YYYY')

		expect(parsed?.getFullYear()).toBe(2026)

		expect(parsed?.getMonth()).toBe(5)

		expect(parsed?.getDate()).toBe(15)

		expect(parsed?.getHours()).toBe(0)
	})

	it('parses day-first and ISO-style formats', () => {
		expect(parseDateText('15/06/2026', 'DD/MM/YYYY')?.getMonth()).toBe(5)

		expect(parseDateText('2026-06-15', 'YYYY-MM-DD')?.getDate()).toBe(15)
	})

	it('rejects partial text', () => {
		expect(parseDateText('06/15/202', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('06/15', 'MM/DD/YYYY')).toBeUndefined()
	})

	it('rejects impossible calendar dates', () => {
		expect(parseDateText('02/31/2025', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('00/15/2026', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('06/00/2026', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('06/15/0000', 'MM/DD/YYYY')).toBeUndefined()
	})

	it('applies leap-year rules to February', () => {
		expect(parseDateText('02/29/2024', 'MM/DD/YYYY')?.getDate()).toBe(29)

		expect(parseDateText('02/29/2025', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('02/29/1900', 'MM/DD/YYYY')).toBeUndefined()

		expect(parseDateText('02/29/2000', 'MM/DD/YYYY')?.getDate()).toBe(29)
	})

	it('keeps low four-digit years instead of mapping them to 19xx', () => {
		expect(parseDateText('06/15/0050', 'MM/DD/YYYY')?.getFullYear()).toBe(50)
	})
})

describe('formatDateValue', () => {
	it('zero-pads each segment in format order', () => {
		const date = new Date(2026, 5, 1)

		expect(formatDateValue(date, 'MM/DD/YYYY')).toBe('06/01/2026')

		expect(formatDateValue(date, 'DD/MM/YYYY')).toBe('01/06/2026')

		expect(formatDateValue(date, 'YYYY-MM-DD')).toBe('2026-06-01')
	})

	it('round-trips through parseDateText', () => {
		const date = new Date(2026, 11, 31)

		expect(parseDateText(formatDateValue(date, 'MM/DD/YYYY'), 'MM/DD/YYYY')?.getTime()).toBe(
			date.getTime(),
		)
	})
})
