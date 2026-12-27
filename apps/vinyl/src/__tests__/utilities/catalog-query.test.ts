import { describe, expect, it } from 'vitest'
import { albumQuery, readBarcode, searchQuery } from '../../utilities/catalog-query'

const ONLY_VINYL =
	'(format:"Vinyl" OR format:"12\\" Vinyl" OR format:"10\\" Vinyl" OR format:"7\\" Vinyl")'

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

describe('searchQuery', () => {
	it('asks for nothing without a word', () => {
		expect(searchQuery('  ')).toBeNull()
	})

	it('asks for a barcode, which can be the catalog number too', () => {
		expect(searchQuery('880882162313')).toBe(
			`(barcode:880882162313 OR catno:"880882162313") AND ${ONLY_VINYL}`,
		)
	})

	it('asks for each word in the title, the artist, or the number, and lets the last one be a start', () => {
		expect(searchQuery('Rumours  Fleet')).toBe(
			`(((release:"Rumours" OR artist:"Rumours" OR catno:"Rumours") AND (release:"Fleet" OR artist:"Fleet" OR catno:"Fleet" OR release:fleet* OR artist:fleet*)) OR catno:"Rumours Fleet") AND ${ONLY_VINYL}`,
		)
	})

	it('takes the marks of the query language as text', () => {
		const query = searchQuery('AC/DC "live" \\')

		expect(query).toContain('release:"AC/DC"')

		expect(query).toContain('release:"\\"live\\""')

		expect(query).toContain('release:"\\\\"')
	})

	it('cuts a text that is too long for the catalog', () => {
		expect(searchQuery('a'.repeat(5000))?.length).toBeLessThan(2000)
	})
})

it('asks for each vinyl pressing of an album', () => {
	expect(albumQuery('in-rainbows')).toBe(`rgid:"in-rainbows" AND ${ONLY_VINYL}`)
})
