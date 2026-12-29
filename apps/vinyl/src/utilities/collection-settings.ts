import type { GridPinningState, GridProps } from 'ui/modules/grid'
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

/** The columns of the Grid, in their first order. The column of the cover has no title, so its id is the name that the column manager shows. */
export const COLUMN_IDS = [
	'Cover',
	'title',
	'artist',
	'year',
	'label',
	'folder',
	'number',
	'format',
	'condition',
	'rating',
	'added',
] as const

export type ColumnId = (typeof COLUMN_IDS)[number]

const VIEWS = ['wall', 'list'] as const

/**
 * The collection as a wall of pictures, or as a list. The page names the wall
 * "Grid". The code does not, because the list is the rows of a `Grid`.
 */
export type CollectionView = (typeof VIEWS)[number]

const PICTURES = ['cover', 'record'] as const

/** What the two views show of each record: its cover, or the disc itself. */
export type RecordPicture = (typeof PICTURES)[number]

/** The size of a cover in the Grid. */
export type GridCoverSize = NonNullable<GridProps<unknown>['phoneLeadSize']>

const COVER_SIZES: readonly GridCoverSize[] = ['sm', 'md', 'lg']

const PINS: readonly GridPinningState[string][] = ['left', 'right', 'none']

export type CollectionSettings = {
	view: CollectionView
	picture: RecordPicture
	coverSize: GridCoverSize
	sort: RecordSort
	/** The columns that the user hides. */
	hidden: readonly ColumnId[]
	/** The order of the columns. */
	order: readonly ColumnId[]
	/** The columns that the user holds at an edge of the Grid. */
	pins: GridPinningState
}

/**
 * The settings of a user who changed none. Covers are first, because a person
 * knows a record by its cover. The hidden columns are those that few records
 * need on view.
 */
const DEFAULTS: CollectionSettings = {
	view: 'wall',
	picture: 'cover',
	coverSize: 'md',
	sort: NEWEST_FIRST,
	hidden: ['label', 'folder', 'number', 'format', 'condition'],
	order: COLUMN_IDS,
	pins: {},
}

/** The one of `options` that `value` is, or `undefined` for none. */
function findOption<T>(options: readonly T[], value: unknown): T | undefined {
	return options.find((option) => option === value)
}

/** The columns that `value` lists, or `undefined` when it is not a list. */
function readColumns(value: unknown): ColumnId[] | undefined {
	if (!Array.isArray(value)) return undefined

	const listed = new Set(value)

	return COLUMN_IDS.filter((id) => listed.has(id))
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

/** Every column, in the stored order. A column that the order does not have, because it is newer, is last. */
function readOrder(value: unknown): ColumnId[] | undefined {
	if (!Array.isArray(value)) return undefined

	const listed = value.map((id) => findOption(COLUMN_IDS, id)).filter((id) => id !== undefined)

	return [...new Set([...listed, ...COLUMN_IDS])]
}

/** The pins of the columns that the Grid has. */
function readPins(value: unknown): GridPinningState {
	const stored = readFields(value)

	return Object.fromEntries(
		COLUMN_IDS.flatMap((id) => {
			const pin = findOption(PINS, stored[id])

			return pin ? [[id, pin]] : []
		}),
	)
}

/** The settings in the value of the cookie. A missing or unknown field has its default. */
export function parseSettings(cookie = ''): CollectionSettings {
	const { view, picture, wallPicture, coverSize, sort, hidden, order, pins } = readFields(
		readJson(cookie),
	)

	return {
		view: readView(view) ?? DEFAULTS.view,
		// An older cookie has the name `wallPicture`, from when only the wall had the choice.
		picture: findOption(PICTURES, picture ?? wallPicture) ?? DEFAULTS.picture,
		coverSize: findOption(COVER_SIZES, coverSize) ?? DEFAULTS.coverSize,
		sort: readSort(sort) ?? DEFAULTS.sort,
		hidden: readColumns(hidden) ?? DEFAULTS.hidden,
		order: readOrder(order) ?? DEFAULTS.order,
		pins: readPins(pins),
	}
}

/** The value of the cookie for `settings`. */
export function formatSettings({ sort, ...settings }: CollectionSettings): string {
	return JSON.stringify({ ...settings, sort: [sort.by, sort.direction] })
}
