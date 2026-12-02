/**
 * Pure fit math for the stacked legend's row cap, and for the columns of the
 * side panel of a pie: how many entries show before the rest collapse into a
 * `+N` overflow chip. Kept React-free so the packing
 * logic is unit-testable without a layout engine. The measurement that feeds it
 * (each entry's wrapped row and far edge) is the browser's job. Deciding the
 * cut from those numbers is this file's.
 *
 * A stacked band is capped to a tier-resolved number of rows. It can therefore
 * never take unbounded height from the aspect box and crush the plot. Entries
 * past the cap do not clip silently. They fold into a chip that opens the same
 * switchboard, so the count is exact and every switch stays reachable.
 */

/** One measured legend entry: its wrapped row (0-based) and its far edge in the container's content box. @internal */
export type LegendEntryRect = {
	/** The row the entry wrapped onto, `0` the first: from its top offset over the row height. */
	row: number
	/** The far edge of the entry, in px from the inline start of the content box: its right edge, or its left edge in RTL. */
	right: number
}

/**
 * The reserve a `+N` chip needs beside the last visible entry: a gap plus the
 * chip's own box. A fixed estimate, not a measurement. The chip reads `+N` (a
 * digit or two after a plus), whose width barely varies. The proportional series
 * labels the fit measures exactly are the contrast. Generous enough that the chip never
 * itself overflows the row it is reserved on.
 *
 * @internal
 */
export const OVERFLOW_CHIP_RESERVE = 48

/**
 * How many of the measured `rects` show before the `+N` chip, given a `maxRows`
 * cap. Everything fits (no chip) when no entry wrapped past the cap; the full
 * count returns. Otherwise the cut is the entries within the cap. It is trimmed
 * back while the last one sits on the final capped row with no room for the chip
 * beside it. The chip therefore always lands on a row it fits, rather than
 * spilling to a new one. Entries wrap in order, so the first `n` rects are exactly the first
 * `n` entries: the return is a prefix length.
 *
 * @param rects - Each entry's wrapped row and far edge, in DOM (wrap) order.
 * @param maxRows - The tier's row cap; `0` shows nothing (the legend is gone).
 * @param containerWidth - The wrap's content-box width, the far edge the chip
 * must fit inside.
 * @param chipReserve - The room the chip needs beside the last entry ({@link
 * OVERFLOW_CHIP_RESERVE}).
 * @internal
 */
export function visibleLegendCount(
	rects: LegendEntryRect[],
	maxRows: number,
	containerWidth: number,
	chipReserve: number,
): number {
	if (maxRows <= 0) return 0

	// Entries wrap top-to-bottom in order, so those within the cap are the leading
	// run; their count is where the overflow begins.
	const withinCap = rects.filter((rect) => rect.row < maxRows).length

	if (withinCap === rects.length) return rects.length

	// Overflow exists, so a chip must fit. Trim the last visible entry while it
	// sits on the final capped row with no room for the chip beside it: an earlier
	// row leaves the final row free for the chip, so it needs no trim.
	let visible = withinCap

	while (visible > 0) {
		const last = rects[visible - 1]

		if (!last || last.row < maxRows - 1) break

		if (last.right + chipReserve <= containerWidth) break

		visible--
	}

	return visible
}

/**
 * The most columns that the side panel of a pie fills before the entries that
 * do not fit fold into a `+N` chip.
 *
 * @internal
 */
export const LEGEND_MAX_COLUMNS = 2

/** The grid of a column legend: its rows, and how many entries show before the `+N` chip. @internal */
export type LegendColumns = {
	/** The rows of each column. The entries fill a column, then the next. */
	rows: number
	/** The count of the leading entries that show. The chip holds the rest. */
	shown: number
}

/**
 * The grid of a column legend in a panel of `height`. The entries fill one
 * column while they fit its height. More entries open more columns, up to
 * `maxColumns`, and the columns share the entries evenly. Only when every
 * column is full do the rest fold into a `+N` chip, which takes the last cell.
 * A panel too short for one entry shows the chip alone.
 *
 * @param count - The count of the entries.
 * @param height - The height of the panel.
 * @param rowHeight - The height of one entry. Each entry has the same height.
 * @param gap - The gap between two rows.
 * @param maxColumns - The most columns that the width of the panel holds, up
 * to {@link LEGEND_MAX_COLUMNS}.
 * @internal
 */
export function legendColumns(
	count: number,
	height: number,
	rowHeight: number,
	gap: number,
	maxColumns = LEGEND_MAX_COLUMNS,
): LegendColumns {
	const fit = rowHeight > 0 ? Math.max(0, Math.floor((height + gap) / (rowHeight + gap))) : count

	if (count <= fit) return { rows: count, shown: count }

	if (fit === 0) return { rows: 1, shown: 0 }

	const columns = Math.max(1, Math.min(maxColumns, LEGEND_MAX_COLUMNS, Math.ceil(count / fit)))

	if (count <= fit * columns) return { rows: Math.ceil(count / columns), shown: count }

	return { rows: fit, shown: fit * columns - 1 }
}
