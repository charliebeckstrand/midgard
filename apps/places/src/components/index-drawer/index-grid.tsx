'use client'

import { useMemo, useRef, useState } from 'react'
import type { GridColumn, GridProps } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Text } from 'ui/text'
import type { MapRecord } from '../../types'
import type { RecordRegions } from '../../utilities/places-view'
import { openingRegion, regionsHolding } from '../../utilities/places-view'
import { RegionPicker } from './region-picker'

/** Props for {@link IndexGrid}. */
export type IndexGridProps<T extends MapRecord> = {
	/**
	 * The records to list. It is what the bar admits rather than everything
	 * stored, so this list and the map under it agree about what is in play.
	 */
	items: readonly T[]
	/**
	 * The regions that hold each record, by the record's id, for the region picker.
	 *
	 * Taken inverted rather than as the grouping, because the app already holds it
	 * that way: the picker asks this once per row, and inverting it here would be
	 * the same walk a second time.
	 */
	regionsByItem: RecordRegions
	/**
	 * The region the view is cut to, or `null` for the whole atlas.
	 *
	 * The list opens on it where it holds rows, because the reader came from that
	 * projection and it is a narrowing they already made. Clearing the filter
	 * widens the table back to everything the bar admits.
	 */
	region?: string | null
	/** The columns of the grid. */
	columns: GridColumn<T>[]
	/** The columns that a row shows on a phone, the name first (see `GridProps.phoneColumns`). */
	phoneColumns: GridProps<T>['phoneColumns']
	/** The tile at the start of a row on a phone (see `GridProps.phoneLead`). */
	phoneLead: GridProps<T>['phoneLead']
	/** The order the grid opens in. */
	sort: GridProps<T>['sort']
	/** The placeholder of the search of the grid. */
	searchPlaceholder: string
	/** What the grid says when no row matches. */
	empty: string
	/** Opens one record: the caller selects it and takes the map to it. */
	onOpen: (item: T) => void
}

/**
 * The height of the list with every row in view: its own height, and the rows
 * that its scroll region hides. The on-screen keyboard makes the drawer shorter
 * before the first letter, so the height on the screen alone is too small after
 * the keyboard goes.
 */
function measureList(list: HTMLElement): number {
	let height = list.offsetHeight

	let box = list.querySelector('table')?.parentElement

	while (box && box !== list) {
		height += box.scrollHeight - box.clientHeight

		box = box.parentElement
	}

	return height
}

/**
 * Every record of one kind as a row, for the body of an `IndexDrawer`.
 *
 * The map answers "what is near here" and cannot answer "where was that place
 * called Clearwater". A reader with a hundred places had to remember which dot
 * was which, and a place whose region they had forgotten was not findable at
 * all. This list is the other index into the same set.
 *
 * It lists what the filter bar admits, not everything stored, so the two
 * surfaces never disagree about what is in play. Its own search finds within
 * that, which is why the bar keeps no search of its own.
 */
export function IndexGrid<T extends MapRecord>({
	items,
	regionsByItem,
	region,
	columns,
	phoneColumns,
	phoneLead,
	sort,
	searchPlaceholder,
	empty,
	onOpen,
}: IndexGridProps<T>) {
	const regions = useMemo(() => regionsHolding(items, regionsByItem), [items, regionsByItem])

	// What the reader picked, `null` for all regions, or `undefined` before a pick.
	const [picked, setPicked] = useState<string | null>()

	// Before a pick, the list follows the view. It is not seeded on the mount,
	// because a drawer that opens on a record mounts the list in the view of that
	// record, and the way back then restores the view of the list.
	//
	// A pick that no row holds any more, after a delete or an edit, is no pick.
	// If not, the table stays empty, and with one region left, the picker that
	// clears it is gone.
	const pick = openingRegion(picked === undefined ? region : picked, regions)

	// Narrowed before the grid sees it, so the grid's own search, sort and count
	// are all of the same set the reader is looking at. The grid reads its rows
	// and never changes them, so the whole list goes in as it is.
	const rows = useMemo(
		() =>
			pick === null ? items : items.filter((item) => regionsByItem.get(item.id)?.includes(pick)),
		[items, pick, regionsByItem],
	)

	const listRef = useRef<HTMLDivElement>(null)

	// The height that the list keeps during a search, or `undefined` without one.
	const [searchHeight, setSearchHeight] = useState<number>()

	// The drawer takes the height of its rows, so a search that removes rows would
	// move the search field. The list thus keeps the height that it had before the
	// first letter.
	function holdHeight(query: string) {
		if (query === '') setSearchHeight(undefined)
		else if (searchHeight === undefined && listRef.current) {
			setSearchHeight(measureList(listRef.current))
		}
	}

	return (
		// `maxHeight="fill"` rather than a measured one: the grid takes the box it is
		// given and flexes its scroll region to the remainder, so the rows scroll
		// under a sticky header without this file having to know the height of the
		// trail above it or the panel's own insets.
		//
		// `pagination={false}` keeps every row in that region. A reader who has been
		// somewhere every week for five years has a list this drawer must not render
		// whole, so past 100 rows the grid windows them.
		<div ref={listRef} className="flex min-h-0 flex-col" style={{ height: searchHeight }}>
			<Grid<T>
				columns={columns}
				phoneColumns={phoneColumns}
				phoneLead={phoneLead}
				rows={rows}
				// The second filter, on the grid's own row across from its search, because
				// the two do the same job. With every row in one region there is no choice
				// to make, so the grid gets no picker. On a phone, the grid gives a picker
				// its own line and puts the sort and filter menus there. With no picker,
				// the menus are on the line of the search.
				toolbar={
					regions.length < 2 ? undefined : (
						<RegionPicker regions={regions} value={pick} onValueChange={setPicked} />
					)
				}
				getKey={(item) => item.id}
				search={{ placeholder: searchPlaceholder, onValueChange: holdHeight }}
				sort={sort}
				onRowClick={onOpen}
				maxHeight="fill"
				pagination={false}
				header={{ position: 'sticky' }}
				hover
				empty={<Text>{empty}</Text>}
			/>
		</div>
	)
}
