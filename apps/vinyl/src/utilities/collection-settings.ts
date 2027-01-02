import type { RecordSort } from './record-sort'
import { NEWEST_FIRST, SORT_KEYS } from './record-sort'

/*
 * How the collection shows. The settings are in one cookie, so the server
 * renders the page with those of the user, and the first paint is the final
 * layout (CONVENTIONS §3.13). What the collection shows, such as the records of
 * one artist, is in the address (`useCollectionAddress`).
 */

/** The cookie that holds the settings. */
export const SETTINGS_COOKIE = 'vinyl-collection'

const VIEWS = ['wall', 'list'] as const

/**
 * The collection as a wall of pictures, or as a list. The page names the wall "Grid".
 */
export type CollectionView = (typeof VIEWS)[number]

const PICTURES = ['cover', 'record'] as const

/** What the two views show of each record: its cover, or the disc itself. */
export type RecordPicture = (typeof PICTURES)[number]

const COVER_SIZES = ['sm', 'md', 'lg'] as const

/** The size of the pictures in the two views. */
export type CoverSize = (typeof COVER_SIZES)[number]

export type CollectionSettings = {
	view: CollectionView
	picture: RecordPicture
	coverSize: CoverSize
	sort: RecordSort
}

/** The settings of a user who changed none. A person knows a record by its cover. */
const DEFAULTS: CollectionSettings = {
	view: 'wall',
	picture: 'cover',
	coverSize: 'md',
	sort: NEWEST_FIRST,
}

/** The one of `options` that `value` is, or `undefined` for none. */
function findOption<T>(options: readonly T[], value: unknown): T | undefined {
	return options.find((option) => option === value)
}

/** The fields of `value`, or none when it is not an object. */
function readFields(value: unknown): Record<string, unknown> {
	return typeof value === 'object' && value !== null ? { ...value } : {}
}

/** The view that `value` names. An older cookie names the list `grid`. */
function readView(value: unknown): CollectionView | undefined {
	return value === 'grid' ? 'list' : findOption(VIEWS, value)
}

/** The value in the JSON of the cookie, or `undefined` when it is not JSON. */
function readJson(cookie: string): unknown {
	try {
		return JSON.parse(cookie)
	} catch {
		return undefined
	}
}

function readSort(value: unknown): RecordSort | undefined {
	if (!Array.isArray(value)) return undefined

	const by = findOption(SORT_KEYS, value[0])

	const direction = findOption(['asc', 'desc'] as const, value[1])

	return by && direction && { by, direction }
}

/** The settings in the value of the cookie. A missing or unknown field has its default. */
export function parseSettings(cookie = ''): CollectionSettings {
	const { view, picture, wallPicture, coverSize, sort } = readFields(readJson(cookie))

	return {
		view: readView(view) ?? DEFAULTS.view,
		// An older cookie has the name `wallPicture`, from when only the wall had the choice.
		picture: findOption(PICTURES, picture ?? wallPicture) ?? DEFAULTS.picture,
		coverSize: findOption(COVER_SIZES, coverSize) ?? DEFAULTS.coverSize,
		sort: readSort(sort) ?? DEFAULTS.sort,
	}
}

/** The value of the cookie for `settings`. */
export function formatSettings({ sort, ...settings }: CollectionSettings): string {
	return JSON.stringify({ ...settings, sort: [sort.by, sort.direction] })
}
