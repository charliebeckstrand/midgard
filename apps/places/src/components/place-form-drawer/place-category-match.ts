import type { AddressSuggestion } from 'ui/address-input'
import type { PlaceCategory } from '../../types'

/** A set of OpenStreetMap values of one key, or `'*'` for each value of the key. */
type TagValues = '*' | ReadonlySet<string>

/** The OpenStreetMap tags of one category, by key. */
type CategoryTags = { category: PlaceCategory; tags: Readonly<Record<string, TagValues>> }

/**
 * The OpenStreetMap tags that a category stands for. The first entry that has
 * the tag wins, so a bakery is Food and each other shop is Shopping.
 *
 * No entry gives Other. A tag that is not here leaves the category to the
 * reader, because an empty field asks for a choice and a wrong one hides.
 */
const CATEGORY_TAGS: readonly CategoryTags[] = [
	{
		category: 'food',
		tags: {
			amenity: new Set([
				'bar',
				'biergarten',
				'cafe',
				'fast_food',
				'food_court',
				'ice_cream',
				'pub',
				'restaurant',
			]),
			craft: new Set(['brewery', 'distillery', 'winery']),
			shop: new Set([
				'bakery',
				'cheese',
				'chocolate',
				'coffee',
				'confectionery',
				'deli',
				'ice_cream',
				'pastry',
				'tea',
			]),
		},
	},
	{
		category: 'entertainment',
		tags: {
			amenity: new Set([
				'arts_centre',
				'casino',
				'cinema',
				'events_venue',
				'music_venue',
				'nightclub',
				'planetarium',
				'theatre',
			]),
			leisure: new Set([
				'amusement_arcade',
				'bowling_alley',
				'escape_game',
				'miniature_golf',
				'stadium',
				'water_park',
			]),
			tourism: new Set(['aquarium', 'attraction', 'gallery', 'museum', 'theme_park', 'zoo']),
		},
	},
	{
		category: 'nature',
		tags: {
			boundary: new Set(['national_park', 'protected_area']),
			leisure: new Set(['garden', 'nature_reserve', 'park']),
			natural: '*',
			tourism: new Set(['camp_site', 'picnic_site', 'viewpoint']),
			waterway: new Set(['waterfall']),
		},
	},
	{
		category: 'shopping',
		tags: { amenity: new Set(['marketplace']), shop: '*' },
	},
]

/** The OpenStreetMap tag of a match, which the geocoder gives beside its address. */
function readTag(match: AddressSuggestion): { key: string; value: string } | undefined {
	const { osm_key: key, osm_value: value } =
		(match.raw as { properties?: { osm_key?: unknown; osm_value?: unknown } } | undefined)
			?.properties ?? {}

	return typeof key === 'string' && typeof value === 'string' ? { key, value } : undefined
}

/** The category of a match, or `undefined` where its kind of place does not tell. */
export function matchCategory(match: AddressSuggestion): PlaceCategory | undefined {
	const tag = readTag(match)

	if (tag === undefined) return undefined

	return CATEGORY_TAGS.find(({ tags }) => {
		const values = tags[tag.key]

		return values === '*' || values?.has(tag.value) === true
	})?.category
}
