// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { matchCategory } from '../../components/place-form-drawer/place-category-match'

/** A match with an OpenStreetMap tag, as the geocoder gives it. */
const tagged = (key: string, value: string) => ({
	id: 'N1',
	label: 'Match',
	raw: { properties: { osm_key: key, osm_value: value } },
})

describe('matchCategory', () => {
	it.each([
		['amenity', 'restaurant', 'food'],
		['shop', 'bakery', 'food'],
		['shop', 'books', 'shopping'],
		['tourism', 'museum', 'entertainment'],
		['tourism', 'viewpoint', 'nature'],
		['natural', 'beach', 'nature'],
	])('reads %s=%s as %s', (key, value, category) => {
		expect(matchCategory(tagged(key, value))).toBe(category)
	})

	it('leaves the choice to the reader where the tag does not tell', () => {
		expect(matchCategory(tagged('building', 'house'))).toBeUndefined()

		expect(matchCategory(tagged('tourism', 'hotel'))).toBeUndefined()

		expect(matchCategory({ id: 'p1', label: 'Match' })).toBeUndefined()
	})
})
