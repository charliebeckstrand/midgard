import type { GridColumn } from '../../types'
import { hasAggregation } from '../grid-aggregate'
import { MANUAL_GROUP_PLACEHOLDER_ROWS } from '../grid-constants'
import type { GridManualGroupSegment } from '../grid-group/segments'
import { manualSegmentOpen } from '../grid-group/segments'
import type { GridGroup, GridLeaf } from '../grid-group/tree'
import { hasLeafKey } from '../grid-group/tree'

/**
 * The phase of a row of the body.
 *
 * - An `open` row is in view as usual.
 * - A `closed` row is the row of a closed group or panel that a body without a
 *   window keeps mounted, so that its reveal plays when it opens again.
 * - A `closing` row is the row of a closed group or panel that a window keeps
 *   until its reveal lands, or until it leaves the window.
 *
 * @internal
 */
export type GridItemPhase = 'open' | 'closed' | 'closing'

/**
 * The motion of one row, as a windowed body tracks it, by the React key of its
 * item.
 *
 * - A closing row stays as an item until its reveal lands, or until it leaves
 *   the window. `size` is the height it had in view, which is its first height guess under its closing key.
 * - An entering row mounts closed and opens over the transition.
 *
 * @internal
 */
export type GridItemMotion = { phase: 'closing'; size: number } | { phase: 'entering' }

/**
 * The part of an item that each kind shares. `key` is the item key: the cursor
 * names a row by it, and a window caches the measured height against it.
 * `reactKey` stays the open key while a row closes, so React keeps its node and
 * its transition. A closing row takes the key `closing:<reactKey>`, so its
 * shrinking height does not replace the open height. `size` is the first height
 * guess of a closing row. `position` is the 0-based place among the rows that
 * assistive tech sees, and it is `-1` for a row that it does not see.
 * `stripe` is the 0-based place among the rows that the zebra stripes of the
 * table shade (see {@link gridItems}). It is absent for a row that they do not
 * shade.
 *
 * @internal
 */
type ItemBase = {
	key: string
	reactKey: string
	position: number
	phase: GridItemPhase
	size?: number
	stripe?: number
}

/**
 * One row of a Grid body. Each kind has a prefixed key, because a consumer key
 * can look like a group id.
 *
 * - `data` is a row of a flat or a master-detail body: `row:<rowKey>`.
 *   `dataIndex` is its index in the rows of the body. It carries its key, because
 *   a window can hold the items of the rows before the last change.
 * - `section` is the subtitle above the first row of a section:
 *   `section:<rowKey>`, with the key of that row. `label` is its text. It takes
 *   a position when the sections are `indexed` (see {@link GridSections}).
 * - `detail` is the panel of a master-detail row or leaf: `detail:<rowKey>`.
 *   `parent` is the item key of its row.
 * - `groupHeader` is the header of a client or a server group:
 *   `group:<group.id>`, or `group:<header.id>`. `group` is the client group, and
 *   `header` is the row of a server group; the other is `null`. `id` is the id
 *   that toggles the group (see `toggleCursor`).
 * - `leaf` is a row of a client or a server group: `leaf:<leaf.id>`. `group`
 *   is its client group, or `null` under server grouping. `parent` is the item
 *   key of its header, or `undefined` in a leading run with no header.
 * - `total` is the total row of a client group: `total:<group.id>`.
 * - `placeholder` is a loading row of an open server group whose leaves did not
 *   arrive: `placeholder:<header.id>:<index>`. Assistive tech does not see it.
 *
 * A header and a leaf give their place in their set (`place`, 0-based, and
 * `setSize`) when the body knows it. A treegrid gives it to assistive tech,
 * because a window renders only some rows of each set.
 *
 * @internal
 */
export type GridItem<T> = ItemBase &
	(
		| { kind: 'data'; row: T; rowKey: string | number; dataIndex: number }
		| { kind: 'section'; label: string }
		| { kind: 'detail'; row: T; rowKey: string | number; parent: string }
		| {
				kind: 'groupHeader'
				id: string | number
				value: unknown
				count: number
				expanded: boolean
				group: GridGroup<T> | null
				header: GridLeaf<T> | null
				place: number | undefined
				setSize: number | undefined
		  }
		| {
				kind: 'leaf'
				leaf: GridLeaf<T>
				group: GridGroup<T> | null
				parent: string | undefined
				place: number | undefined
				setSize: number | undefined
		  }
		| { kind: 'total'; group: GridGroup<T>; parent: string }
		| { kind: 'placeholder'; parent: string }
	)

/** The master-detail wiring that the item builders read. @internal */
type DetailWiring<T> = {
	expanded: ReadonlySet<string | number>
	isRowExpandable: (row: T) => boolean
}

/**
 * The master-detail wiring of a body. `indexed` tells whether an open panel
 * takes a place (see `GridDetailExpansion.indexed`). @internal
 */
export type GridItemDetails<T> = DetailWiring<T> & { indexed: boolean }

/**
 * The sections of a body. `read` gives the text of the section of a row.
 * `indexed` tells whether a subtitle takes a place, as an open panel does (see
 * `GridDetailExpansion.indexed`). @internal
 */
export type GridSections<T> = { read: (row: T) => string; indexed: boolean }

/**
 * What one body shows, as {@link gridItems} reads it.
 *
 * - `flat`: the rows, each a `data` item.
 * - `sectioned`: the rows, with a subtitle before each row whose section
 *   differs from that of the row before it.
 * - `detail`: the rows, each followed by its panel.
 * - `grouped`: the client groups, in display order. `totaled` tells whether
 *   each group shows a total row.
 * - `manual`: the segments of a server grouping, in display order, and the
 *   expanded group keys. `paged` tells whether the backend pages the rows.
 *   A page holds only some of the groups, so a header then gives no place.
 *
 * A grouped or a manual source with `details` follows each leaf with its
 * panel, as a `detail` source follows each row. The panel of a leaf in a
 * closed group is closed too.
 *
 * @internal
 */
export type GridItemSource<T> =
	| { kind: 'flat'; rows: readonly T[]; rowKeys: (string | number)[] }
	| {
			kind: 'sectioned'
			rows: readonly T[]
			rowKeys: (string | number)[]
			sections: GridSections<T>
	  }
	| {
			kind: 'detail'
			rows: readonly T[]
			rowKeys: (string | number)[]
			expansion: GridItemDetails<T>
	  }
	| {
			kind: 'grouped'
			groups: GridGroup<T>[]
			totaled: boolean
			details: GridItemDetails<T> | null
	  }
	| {
			kind: 'manual'
			segments: readonly GridManualGroupSegment<T>[]
			expanded: ReadonlySet<string | number>
			paged: boolean
			details: GridItemDetails<T> | null
	  }

/**
 * How {@link gridItems} treats the rows of a closed group or panel.
 * `keepCollapsed` keeps each as a `closed` item. A body without a window sets
 * it, because it keeps every row mounted. A window does not, and it keeps only
 * the rows that `motions` marks as closing.
 *
 * @internal
 */
export type GridItemOptions = {
	keepCollapsed: boolean
	motions: ReadonlyMap<string, GridItemMotion>
}

/** The text key of a group (see {@link GridGroup.key}), which keys its color and its order. @internal */
export function getGroupKey<T>(group: GridGroup<T>): string | number {
	return group.key
}

/**
 * Whether each group shows a total row: `groupTotalRow` is set, and a visible
 * column aggregates. @internal
 */
export function groupTotaled<T>(
	groupTotalRow: boolean | undefined,
	columns: GridColumn<T>[],
): boolean {
	return groupTotalRow === true && hasAggregation(columns)
}

/** The open key of a leaf, which is also its React key. @internal */
export function leafItemKey(leafId: string): string {
	return `leaf:${leafId}`
}

/** The open key of a group total, which is also its React key. @internal */
export function totalItemKey(groupId: string): string {
	return `total:${groupId}`
}

/** The key of a group header, client or server, which is also its React key. @internal */
export function groupItemKey(groupId: string): string {
	return `group:${groupId}`
}

/** The key of a data row, which is also its React key. @internal */
export function rowItemKey(rowKey: string | number): string {
	return `row:${rowKey}`
}

/** The open key of a detail panel, which is also its React key. @internal */
export function detailItemKey(rowKey: string | number): string {
	return `detail:${rowKey}`
}

/** The keys of a loading row of a server group, in their order. @internal */
function placeholderItemKeys(headerId: string, count: number): string[] {
	return Array.from(
		{ length: Math.min(count, MANUAL_GROUP_PLACEHOLDER_ROWS) },
		(_, index) => `placeholder:${headerId}:${index}`,
	)
}

/**
 * The open keys of the rows of some leaves, in display order: each leaf, then
 * its panel while the panel is open. @internal
 */
function leafRowKeys<T>(leaves: readonly GridLeaf<T>[], details: DetailWiring<T> | null): string[] {
	const keys: string[] = []

	for (const leaf of leaves) {
		keys.push(leafItemKey(leaf.id))

		if (details && leafPanelOpen(leaf, details)) keys.push(detailItemKey(leaf.key))
	}

	return keys
}

/**
 * The open keys of the rows of a client group, in display order: its leaves
 * with their open panels, then its total. A window closes these rows with the
 * group. @internal
 */
export function groupRowKeys<T>(
	group: GridGroup<T>,
	totaled: boolean,
	details: DetailWiring<T> | null,
): string[] {
	const keys = leafRowKeys(group.leaves, details)

	if (totaled) keys.push(totalItemKey(group.id))

	return keys
}

/**
 * The open keys of the rows of a server group, in display order: its leaves,
 * or its loading rows while its leaves did not arrive (see
 * {@link manualShowsPlaceholder}). @internal
 */
export function manualRowKeys<T>(
	segment: GridManualGroupSegment<T>,
	details: DetailWiring<T> | null,
): string[] {
	if (segment.header && manualShowsPlaceholder(segment)) {
		return placeholderItemKeys(segment.header.id, segment.info?.count ?? 0)
	}

	return leafRowKeys(segment.leaves, details)
}

/**
 * Whether a server group shows loading rows in place of its leaves: the
 * backend counts its leaves, and none arrived yet (the `onGroupExpand` fetch is
 * in flight). A group that the backend reports empty shows nothing. @internal
 */
function manualShowsPlaceholder<T>(segment: GridManualGroupSegment<T>): boolean {
	return segment.info !== null && segment.leaves.length === 0 && segment.info.count > 0
}

/**
 * Whether the panel of `row` is open: its key is expanded, and the row can
 * expand. @internal
 */
export function detailOpen<T>(row: T, key: string | number, expansion: DetailWiring<T>): boolean {
	return expansion.expanded.has(key) && expansion.isRowExpandable(row)
}

/**
 * Whether a leaf has a panel: the row can expand, and the leaf has a key. A
 * leaf of a server group with no key takes an id from its place, which does not
 * follow the row, so an expanded key could not name it. @internal
 */
export function leafHasPanel<T>(leaf: GridLeaf<T>, expansion: DetailWiring<T>): boolean {
	return hasLeafKey(leaf) && expansion.isRowExpandable(leaf.row)
}

/** Whether the panel of a leaf is open, whatever the state of its group. @internal */
function leafPanelOpen<T>(leaf: GridLeaf<T>, expansion: DetailWiring<T>): boolean {
	return leafHasPanel(leaf, expansion) && expansion.expanded.has(leaf.key)
}

/** The size of a closing row in `motions`, or `undefined` when the row is not closing. @internal */
function closingSize(
	motions: ReadonlyMap<string, GridItemMotion>,
	key: string,
): number | undefined {
	const motion = motions.get(key)

	return motion?.phase === 'closing' ? motion.size : undefined
}

/**
 * The state of one walk of {@link gridItems}: the item list, the next
 * position, the next stripe, and the options. @internal
 */
type Walk<T> = GridItemOptions & { items: GridItem<T>[]; position: number; stripe: number }

/**
 * Whether the zebra stripes shade the rows of an item kind: a data row, a
 * leaf, a group header, and a group total. A detail panel, a loading
 * placeholder, and the subtitle of a section are not rows of the list, so they
 * take no stripe. @internal
 */
function hasStripe<T>({ kind }: GridItem<T>): boolean {
	return kind !== 'detail' && kind !== 'placeholder' && kind !== 'section'
}

/**
 * Pushes one row, an item that the caller builds open under its open key with
 * no position. An open row takes the next position when `counted`, and the
 * next stripe when its kind {@link hasStripe}. A row that
 * is not open is a `closed` item under `keepCollapsed`, a `closing` item under
 * its closing key while `motions` marks it as closing, and no item otherwise.
 * The walk sets the fields of the new item in place, because a copy of each
 * item makes the list of a large body slower. @internal
 */
function pushRow<T>(walk: Walk<T>, item: GridItem<T>, open: boolean, counted = true): void {
	if (open) {
		if (counted) item.position = walk.position++

		if (hasStripe(item)) item.stripe = walk.stripe++

		walk.items.push(item)

		return
	}

	if (walk.keepCollapsed) {
		item.phase = 'closed'

		walk.items.push(item)

		return
	}

	const size = closingSize(walk.motions, item.reactKey)

	if (size === undefined) return

	item.key = `closing:${item.reactKey}`

	item.phase = 'closing'

	item.size = size

	walk.items.push(item)
}

/**
 * Whether the walk visits the rows of a closed group: under `keepCollapsed`, or
 * while a row closes. With no motion a window has no closing row, so the rows
 * of a closed group cost nothing. @internal
 */
function visitsClosed<T>(walk: Walk<T>): boolean {
	return walk.keepCollapsed || walk.motions.size > 0
}

/** The open `data` item of one row, with no position. @internal */
function dataItem<T>(row: T, rowKey: string | number, dataIndex: number): GridItem<T> {
	const key = rowItemKey(rowKey)

	return { position: -1, phase: 'open', kind: 'data', key, reactKey: key, row, rowKey, dataIndex }
}

/** The open `section` item of the section that starts at a row, with no position. @internal */
function sectionItem<T>(label: string, rowKey: string | number): GridItem<T> {
	const key = `section:${rowKey}`

	return { position: -1, phase: 'open', kind: 'section', key, reactKey: key, label }
}

/**
 * The text of the section that starts at a row, or `undefined` for a row whose
 * section is that of the row before it. @internal
 */
function startedSection<T>(
	rows: readonly T[],
	index: number,
	{ read }: GridSections<T>,
): string | undefined {
	const label = read(rows[index] as T)

	return index > 0 && label === read(rows[index - 1] as T) ? undefined : label
}

/** Pushes the rows of a flat, a sectioned, or a master-detail body. @internal */
function pushRows<T>(
	walk: Walk<T>,
	source: Extract<GridItemSource<T>, { kind: 'flat' | 'sectioned' | 'detail' }>,
): void {
	const expansion = source.kind === 'detail' ? source.expansion : null

	const sections = source.kind === 'sectioned' ? source.sections : null

	source.rows.forEach((row, dataIndex) => {
		const rowKey = source.rowKeys[dataIndex] as string | number

		const label = sections && startedSection(source.rows, dataIndex, sections)

		if (sections && label != null) {
			pushRow(walk, sectionItem(label, rowKey), true, sections.indexed)
		}

		const item = dataItem(row, rowKey, dataIndex)

		pushRow(walk, item, true)

		// A row that `isRowExpandable` rejects has no panel, so `render` never sees it.
		if (expansion?.isRowExpandable(row)) pushDetail(walk, row, rowKey, item.key, true, expansion)
	})
}

/**
 * Pushes the panel of a row or a leaf that can expand, after the row. The
 * panel is open while its key is expanded and the row itself is open, so the
 * panel of a leaf closes with its group. @internal
 */
function pushDetail<T>(
	walk: Walk<T>,
	row: T,
	rowKey: string | number,
	parent: string,
	rowOpen: boolean,
	details: GridItemDetails<T>,
): void {
	const open = rowOpen && details.expanded.has(rowKey)

	if (!open && !visitsClosed(walk)) return

	const key = detailItemKey(rowKey)

	pushRow(
		walk,
		{ position: -1, phase: 'open', kind: 'detail', key, reactKey: key, row, rowKey, parent },
		open,
		details.indexed,
	)
}

/** Pushes one leaf of a group, then its panel when the leaf has one. @internal */
function pushLeaf<T>(
	walk: Walk<T>,
	item: Extract<GridItem<T>, { kind: 'leaf' }>,
	open: boolean,
	details: GridItemDetails<T> | null,
): void {
	const parent = item.key

	pushRow(walk, item, open)

	if (details && leafHasPanel(item.leaf, details)) {
		pushDetail(walk, item.leaf.row, item.leaf.key, parent, open, details)
	}
}

/** Pushes each client group: its header, then its leaves and its total. @internal */
function pushGroups<T>(
	walk: Walk<T>,
	source: Extract<GridItemSource<T>, { kind: 'grouped' }>,
): void {
	const { groups, totaled, details } = source

	groups.forEach((group, place) => {
		const parent = groupItemKey(group.id)

		pushRow(
			walk,
			{
				position: -1,
				phase: 'open',
				kind: 'groupHeader',
				key: parent,
				reactKey: parent,
				id: group.id,
				value: group.value,
				// The group size, after the filters, since filtering prunes the leaves.
				count: group.leaves.length,
				expanded: group.expanded,
				group,
				header: null,
				place,
				setSize: groups.length,
			},
			true,
		)

		const open = group.expanded

		if (!open && !visitsClosed(walk)) return

		const setSize = group.leaves.length

		group.leaves.forEach((leaf, leafPlace) => {
			const key = leafItemKey(leaf.id)

			pushLeaf(
				walk,
				{
					position: -1,
					phase: 'open',
					kind: 'leaf',
					key,
					reactKey: key,
					leaf,
					group,
					parent,
					place: leafPlace,
					setSize,
				},
				open,
				details,
			)
		})

		if (!totaled) return

		const key = totalItemKey(group.id)

		pushRow(
			walk,
			{ position: -1, phase: 'open', kind: 'total', key, reactKey: key, group, parent },
			open,
		)
	})
}

/**
 * Pushes each segment of a server grouping: its header, then its rows (see
 * {@link pushSegmentRows}). A leading run with no header is always open.
 * @internal
 */
function pushSegments<T>(
	walk: Walk<T>,
	source: Extract<GridItemSource<T>, { kind: 'manual' }>,
): void {
	const headed = source.segments.filter((segment) => segment.header !== null).length

	let place = 0

	for (const segment of source.segments) {
		const open = manualSegmentOpen(segment, source.expanded)

		const { header, info } = segment

		if (header && info) {
			const key = groupItemKey(header.id)

			pushRow(
				walk,
				{
					position: -1,
					phase: 'open',
					kind: 'groupHeader',
					key,
					reactKey: key,
					id: info.key,
					value: info.value,
					count: info.count,
					expanded: open,
					group: null,
					header,
					// A page holds only some of the groups, so a header of a page gives no place.
					place: source.paged ? undefined : place,
					setSize: source.paged ? undefined : headed,
				},
				true,
			)

			place += 1
		}

		if (open || visitsClosed(walk)) pushSegmentRows(walk, segment, open, source.details)
	}
}

/**
 * Pushes the rows of one server segment: its leaves, or the loading rows of an
 * open group whose leaves did not arrive. A loading row takes no position, and
 * a closed group drops it at once. @internal
 */
function pushSegmentRows<T>(
	walk: Walk<T>,
	segment: GridManualGroupSegment<T>,
	open: boolean,
	details: GridItemDetails<T> | null,
): void {
	const { header, info } = segment

	const parent = header ? groupItemKey(header.id) : undefined

	if (parent && manualShowsPlaceholder(segment)) {
		if (!open) return

		for (const key of manualRowKeys(segment, null)) {
			pushRow(
				walk,
				{ position: -1, phase: 'open', kind: 'placeholder', key, reactKey: key, parent },
				true,
				false,
			)
		}

		return
	}

	segment.leaves.forEach((leaf, leafPlace) => {
		const key = leafItemKey(leaf.id)

		pushLeaf(
			walk,
			{
				position: -1,
				phase: 'open',
				kind: 'leaf',
				key,
				reactKey: key,
				leaf,
				group: null,
				parent,
				// The backend counts the leaves of a group. A leading run can continue a
				// group of an earlier page, so its place is not known.
				place: info ? leafPlace : undefined,
				setSize: info?.count,
			},
			open,
			details,
		)
	})
}

/**
 * Builds the item list of a Grid body: the rows that it renders, in display
 * order, each with its key, its position, its stripe, and its phase. The body
 * renders the list, a window renders a part of it, and the cursor walks its
 * open rows (see `cursorRows`).
 *
 * The stripe counts the open rows of the list that the zebra stripes shade.
 * The row carries its parity, and the table shades the row by it (see
 * `itemStripe`). Thus the shade of a row does not change with the rows that
 * the body renders before it, such as a window, its spacers, or a closed row.
 *
 * A closed group or panel gives its rows as `closed` items under
 * `keepCollapsed`, and else only the rows that `motions` marks as closing.
 *
 * @internal
 */
export function gridItems<T>(source: GridItemSource<T>, options: GridItemOptions): GridItem<T>[] {
	const walk: Walk<T> = { ...options, items: [], position: 0, stripe: 0 }

	if (source.kind === 'grouped') pushGroups(walk, source)
	else if (source.kind === 'manual') pushSegments(walk, source)
	else pushRows(walk, source)

	return walk.items
}

/**
 * A list of items that a window reads by index: the count, and the item at an
 * index. @internal
 */
export type GridItemList<I> = { count: number; at: (index: number) => I | undefined }

/** The {@link GridItemList} of an item array. @internal */
export function itemList<I>(items: readonly I[]): GridItemList<I> {
	return { count: items.length, at: (index) => items[index] }
}

/**
 * The {@link GridItemList} of a flat body. It builds each `data` item when the
 * window reads it, and not the list of all the rows, because a flat body opens
 * and closes nothing. The item of each row is the item that
 * {@link gridItems} gives. @internal
 */
export function flatItemList<T>(
	source: Extract<GridItemSource<T>, { kind: 'flat' }>,
): GridItemList<GridItem<T>> {
	const { rows, rowKeys } = source

	return {
		count: rows.length,
		at: (dataIndex) => {
			if (dataIndex < 0 || dataIndex >= rows.length) return undefined

			const item = dataItem(rows[dataIndex] as T, rowKeys[dataIndex] as string | number, dataIndex)

			item.position = dataIndex

			item.stripe = dataIndex

			return item
		},
	}
}

/** The motion of no row: the motions of a body without a window. @internal */
export const NO_MOTIONS: ReadonlyMap<string, GridItemMotion> = new Map()

/**
 * Counts the rows that assistive tech sees in a body: the open items of
 * {@link gridItems} that take a position. It builds no item list.
 *
 * @internal
 */
export function itemRowCount<T>(source: GridItemSource<T>): number {
	if (source.kind === 'flat') return source.rows.length

	if (source.kind === 'sectioned') return sectionedRowCount(source.rows, source.sections)

	if (source.kind === 'detail') {
		const { rows, rowKeys, expansion } = source

		let count = rows.length

		if (!expansion.indexed) return count

		rows.forEach((row, index) => {
			if (detailOpen(row, rowKeys[index] as string | number, expansion)) count += 1
		})

		return count
	}

	if (source.kind === 'grouped') {
		let count = 0

		for (const group of source.groups) {
			count += 1

			if (group.expanded) {
				count += leafRowCount(group.leaves, source.details) + Number(source.totaled)
			}
		}

		return count
	}

	let count = 0

	for (const segment of source.segments) {
		count += Number(segment.header !== null)

		if (manualSegmentOpen(segment, source.expanded) && !manualShowsPlaceholder(segment)) {
			count += leafRowCount(segment.leaves, source.details)
		}
	}

	return count
}

/**
 * Counts the rows of a sectioned body that take a position: each data row, and
 * each subtitle when the sections are indexed. @internal
 */
function sectionedRowCount<T>(rows: readonly T[], sections: GridSections<T>): number {
	if (!sections.indexed) return rows.length

	const started = rows.filter((_, index) => startedSection(rows, index, sections) !== undefined)

	return rows.length + started.length
}

/**
 * Counts the rows of the leaves of an open group that take a position: each
 * leaf, and each open panel when the panels take places. @internal
 */
function leafRowCount<T>(
	leaves: readonly GridLeaf<T>[],
	details: GridItemDetails<T> | null,
): number {
	if (!details?.indexed) return leaves.length

	let count = leaves.length

	for (const leaf of leaves) {
		if (leafPanelOpen(leaf, details)) count += 1
	}

	return count
}
