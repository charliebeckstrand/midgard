import { describe, expect, it } from 'vitest'
import { readBarcode } from '../../utilities/read-barcode'

describe('readBarcode', () => {
	it.each([
		['880882162313', '880882162313'],
		['0880882162313', '0880882162313'],
		['8 80882 16231 3', '880882162313'],
		['8808-8216', '88088216'],
	])('reads %s', (text, barcode) => {
		expect(readBarcode(text)).toBe(barcode)
	})

	it.each(['', '1984', 'TBD0001', '88088216231', '88088216231345'])('refuses %j', (text) => {
		expect(readBarcode(text)).toBeNull()
	})
})
