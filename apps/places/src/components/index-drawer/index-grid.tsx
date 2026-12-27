'use client'

import { useMemo, useRef, useState } from 'react'
import type { GridColumn, GridColumnFilterState, GridProps } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Text } from 'ui/text'
import type { MapRecord } from '../../types'
import { countryLabel } from '../../utilities/country-labels'
import type { RecordRegions } from '../../utilities/places-view'

/** Props for {@link IndexGrid}. */
export type IndexGridProps<T extends MapRecord> = {
	/**
	 * The records to list. It is what the bar admits rather than everything
	 * stored, so this list and the map under it agree about what is in play.
	 */
	items: readonly T[]
	/**
	 * The regions that hold each record, by the record's id, for the filter that the list opens on.
	 *
	 * Taken inverted rather than as the grouping, because the app already holds it
	 * that way: the filter asks this once per row, and inverting it here would be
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

/** No filter, held so its identity is stable. */
const NO_FILTERS: GridColumnFilterState[] = []

/**
 * The filter of the region column that the list opens on: the region of the view,
 * where it holds some of the records and not all of them. If it holds none, the
 * list would open empty. If it holds all, the filter would hide no row and still
 * show as on.
 */
function openingFilters(
	items: readonly MapRecord[],
	regionsByItem: RecordRegions,
	region: string | null | undefined,
): GridColumnFilterState[] {
	if (region == null) return NO_FILTERS

	const held = items.filter((item) => regionsByItem.get(item.id)?.includes(region))

	if (held.length === 0 || held.length === items.length) return NO_FILTERS

	// The rule that the checklist of the column writes. The column holds the label.
	return [
		{
			id: 'region',
			value: {
				id: 'opening',
				type: 'group',
				children: [
					{
						id: 'opening-region',
						type: 'rule',
						field: 'region',
						operator: 'in',
						value: [countryLabel(region)],
					},
				],
			},
		},
	]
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
	// The filters that the reader set, or `undefined` before the first change.
	const [picked, setPicked] = useState<GridColumnFilterState[]>()

	// Before a change, the list follows the view. The filter is not seeded on the
	// mount, because a drawer that opens on a record mounts the list in the view of
	// that record, and the way back then restores the view of the list.
	const opening = useMemo(
		() => openingFilters(items, regionsByItem, region),
		[items, regionsByItem, region],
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
				// The grid reads its rows and never changes them, so the list goes in as it is.
				rows={items}
				columnFilters={{ value: picked ?? opening, onValueChange: setPicked }}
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
