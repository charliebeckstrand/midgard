// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { facetSpan, toColumnFacets } from '../../modules/grid/engine/grid-table/filter-view'

describe('facetSpan', () => {
	it('gives the min and max of the numbers among the values', () => {
		expect(facetSpan([34, 19, 52])).toEqual([19, 52])
	})

	it('reads a numeric string as a number', () => {
		expect(facetSpan(['7', 3, '12.5'])).toEqual([3, 12.5])
	})

	it('reads money, grouped, and accounting values as the grid sorts them', () => {
		expect(facetSpan(['$1,200', '(50)', '7'])).toEqual([-50, 1200])
	})

	it('skips a blank, a nullish, and a non-numeric value', () => {
		expect(facetSpan([null, undefined, '', '  ', 'n/a', true, 8, 4])).toEqual([4, 8])
	})

	it('gives the one value twice for a single number', () => {
		expect(facetSpan([5])).toEqual([5, 5])
	})

	it('gives undefined when no value is a number', () => {
		expect(facetSpan([])).toBeUndefined()

		expect(facetSpan([null, '', 'x'])).toBeUndefined()
	})
})

/** The cells of one row each, as a facet source gives them. */
const cells = (...values: unknown[]) => new Map(values.map((value) => [value, { count: 1 }]))

/** The text of each facet, in order. */
const facetTexts = (...values: unknown[]) =>
	toColumnFacets(cells(...values)).values.map((facet) => facet.value)

describe('toColumnFacets', () => {
	it('orders the values as the grid sorts them, with numbers in numeric order', () => {
		expect(facetTexts('10', '2', 1, 'b', 'a')).toEqual(['1', '2', '10', 'a', 'b'])
	})

	it('orders negatives and money by their numbers, as the column sort does', () => {
		expect(facetTexts(10, '$900', -5, '$1,000', 3, -10)).toEqual([
			'-10',
			'-5',
			'3',
			'10',
			'$900',
			'$1,000',
		])
	})

	it('drops a value that holds only white space, which a rule reads as blank', () => {
		expect(facetTexts(' ', '\t', 'a', null, '')).toEqual(['a'])
	})

	it('gives one value for texts that differ only in case or accents, in the first spelling', () => {
		// The `in` operator of a select filter folds the text, so `cafe` selects
		// the rows of `Café` too, and a second option would select the same rows.
		expect(facetTexts('Café', 'Lee', 'cafe', 'LEE', 'São')).toEqual(['Café', 'Lee', 'São'])
	})

	it('adds the rows of the spellings that fold to one value', () => {
		const tallies = new Map([
			['Café', { count: 2 }],
			['cafe', { count: 3 }],
			['Lee', { count: 1 }],
		])

		expect(toColumnFacets(tallies).values).toMatchObject([
			{ value: 'Café', count: 5 },
			{ value: 'Lee', count: 1 },
		])
	})

	it('gives each item of a list cell, one time for each row, with no content', () => {
		const content = () => 'cell'

		const tallies = new Map<unknown, { count: number; content: () => string }>([
			[['red', 'blue', 'Red', ''], { count: 1, content }],
			['blue', { count: 2, content }],
			[['green', 'red'], { count: 1, content }],
		])

		expect(
			toColumnFacets(tallies).values.map((facet) => [facet.value, facet.count, facet.content?.()]),
		).toEqual([
			['blue', 3, undefined],
			['green', 1, undefined],
			['red', 2, undefined],
		])
	})
})
