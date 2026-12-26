'use client'

import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { writeAddress } from '../../hooks/use-address'
import type { OfficeItem } from '../../utilities/trail'

/**
 * The switch between the overview and the page of each office of an
 * election, or of a region on the pages of a region. An office with no race in
 * the region is disabled.
 *
 * A pick writes the address of the item in place, with no navigation. The
 * layout already renders the view of each item, and shows the view of the
 * address at once (`ElectionViews`). Thus a pick reads nothing from the
 * server, and does not wait for a request in flight, such as a refresh. The
 * router takes the address too, so Back, a reload, and the next refresh go to
 * the page of the item.
 *
 * One switch stays over the views, so a pick keeps the focus on its item, and
 * the mark travels to that item.
 */
export function OfficeSwitch({ items, value }: { items: readonly OfficeItem[]; value: string }) {
	return (
		<Segment
			value={value}
			// A pick writes the address and shows a different view, so an arrow key
			// moves only the focus, and Enter or Space picks.
			activation="manual"
			onValueChange={(next) => {
				const item = items.find((entry) => entry.value === next)

				if (item === undefined || item.disabled) return

				writeAddress(item.href, 'push')
			}}
		>
			<SegmentControl aria-label="Office">
				{items.map((item) => (
					<SegmentItem key={item.value} value={item.value} disabled={item.disabled}>
						{item.label}
					</SegmentItem>
				))}
			</SegmentControl>
		</Segment>
	)
}
