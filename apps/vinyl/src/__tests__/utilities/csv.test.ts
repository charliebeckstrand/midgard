import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../utilities/csv'

describe('parseCsv', () => {
	it('reads quotes, commas, and lines in a field', () => {
		expect(parseCsv('Title,Notes\r\n"Say ""Hi"", now","one\r\ntwo"\r\n')).toEqual([
			['Title', 'Notes'],
			['Say "Hi", now', 'one\r\ntwo'],
		])
	})

	it('keeps an empty field, also at the end of a line', () => {
		expect(parseCsv('a,,c\n,b,\n"",x,""')).toEqual([
			['a', '', 'c'],
			['', 'b', ''],
			['', 'x', ''],
		])
	})

	it('leaves out a blank line', () => {
		expect(parseCsv('a,b\n\n,\n1,2\n\n')).toEqual([
			['a', 'b'],
			['1', '2'],
		])
	})

	it.each(['a,"b', 'a,"b"c', 'a"b'])('refuses %j', (text) => {
		expect(parseCsv(text)).toBeUndefined()
	})
})
