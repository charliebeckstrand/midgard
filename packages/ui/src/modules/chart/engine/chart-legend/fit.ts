/**
 * Pure fit math for the stacked legend's row cap, and for the columns of the
 * side panel of a pie: how many entries show before the rest collapse into a
 * `+N` overflow chip. Kept React-free so the packing
 * logic is unit-testable without a layout engine. The width of each entry
 * comes from the browser after the first paint, and from the table of text
 * widths before it. Packing the row and deciding the cut from those widths is
 * this file's, so the server and the browser cut the row alike.
 *
 * A stacked band is capped to a tier-resolved number of rows. It can therefore
 * never take unbounded height from the aspect box and crush the plot. Entries
 * past the cap do not clip silently. They fold into a chip that opens the same
 * switchboard, so the count is exact and every switch stays reachable.
 */

/** One packed legend entry: its row (0-based) and its far edge in the content box of the row ({@link packLegendRow}). @internal */
export type LegendEntryRect = {
	/** The row the entry wraps onto, `0` the first. */
	row: number
	/** The far edge of the entry, in px from the inline start of the content box. */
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
 * How many of the packed `rects` show before the `+N` chip, given a `maxRows`
 * cap. Everything fits (no chip) when no entry wrapped past the cap; the full
 * count returns. Otherwise the cut is the entries within the cap. It is trimmed
 * back while the last one sits on the final capped row with no room for the chip
 * beside it. The chip therefore always lands on a row it fits, rather than
 * spilling to a new one. Entries wrap in order, so the first `n` rects are exactly the first
 * `n` entries: the return is a prefix length.
 *
 * @param rects - Each entry's packed row and far edge, in DOM (wrap) order.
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

/** The grid of a column legend: its rows, its columns, and how many entries show before the `+N` chip. @internal */
export type LegendColumns = {
	/** The rows of each column. The entries fill a column, then the next. */
	rows: number
	/** The count of the columns that show. */
	columns: number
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

	if (count <= fit) return { rows: count, columns: 1, shown: count }

	if (fit === 0) return { rows: 1, columns: 1, shown: 0 }

	const columns = Math.max(1, Math.min(maxColumns, LEGEND_MAX_COLUMNS, Math.ceil(count / fit)))

	if (count <= fit * columns) return { rows: Math.ceil(count / columns), columns, shown: count }

	return { rows: fit, columns, shown: fit * columns - 1 }
}

/** Whether two grids of a column legend are the same. @internal */
export function sameColumns(a: LegendColumns, b: LegendColumns): boolean {
	return a.rows === b.rows && a.columns === b.columns && a.shown === b.shown
}

/**
 * The rects of entries of `widths` in a wrapping row of `containerWidth`, as
 * the ghost row packs them: from the inline start, with no gap. An entry goes
 * to a new row when it does not fit the room that the row leaves. An entry
 * wider than the row takes the width of the row, because a switch is no wider
 * than its row.
 *
 * @param widths - The width of each entry, in DOM (wrap) order.
 * @internal
 */
export function packLegendRow(
	widths: readonly number[],
	containerWidth: number,
): LegendEntryRect[] {
	let row = 0

	let right = 0

	return widths.map((full) => {
		const width = Math.min(full, containerWidth)

		if (right > 0 && right + width > containerWidth) {
			row++

			right = 0
		}

		right += width

		return { row, right }
	})
}

/** The rows and the cut of a stacked legend from a width of its row. @internal */
export type LegendRange = {
	/** The least width of the row, in px, that the range holds. */
	from: number
	/** The row cap of the range. */
	rows: number
	/** The count of the leading entries that show. The `+N` chip holds the rest. */
	shown: number
}

/**
 * The ranges of row widths in which a stacked legend keeps one row cap and
 * one cut, from `0` up. The server cannot measure the width, so a container
 * query applies the range of the width of the chart. Each condition of the cut
 * holds from a width on: a run of entries fits a row ({@link packLegendRow}),
 * the `+N` chip fits beside an entry ({@link visibleLegendCount}), or the cap
 * takes another row. Thus the ranges start only at those widths: the sums of
 * each run of entries, the same sums with `chipReserve`, and `rowSteps`.
 *
 * @param widths - The width of each entry, in DOM (wrap) order, or `null` when
 * the widths are not known. Each range then shows every entry, and only the
 * cap changes.
 * @param rowsAt - The row cap at a width.
 * @param rowSteps - The widths at which `rowsAt` changes.
 * @param chipReserve - The room the chip needs beside the last entry ({@link
 * OVERFLOW_CHIP_RESERVE}).
 * @internal
 */
export function legendRanges(
	widths: readonly number[] | null,
	count: number,
	rowsAt: (width: number) => number,
	rowSteps: readonly number[],
	chipReserve: number,
): LegendRange[] {
	const starts = new Set([0, ...rowSteps])

	for (let first = 0; widths && first < widths.length; first++) {
		let sum = 0

		for (let last = first; last < widths.length; last++) {
			sum += widths[last] ?? 0

			starts.add(sum)

			starts.add(sum + chipReserve)
		}
	}

	const ranges: LegendRange[] = []

	for (const from of [...starts].sort((a, b) => a - b)) {
		const rows = rowsAt(from)

		// In a row of no width, each entry has no width, so each fits. In a row of
		// some width, an entry wider than the row takes a row of its own. A chart
		// of no width draws no legend, so the range from `0` takes the cut of a
		// row of the least width.
		const width = Math.max(from, Number.MIN_VALUE)

		const shown = widths
			? visibleLegendCount(packLegendRow(widths, width), rows, width, chipReserve)
			: count

		const previous = ranges.at(-1)

		if (previous?.rows === rows && previous.shown === shown) continue

		ranges.push({ from, rows, shown })
	}

	return ranges
}

/** The grid of a column legend from a height of its panel. @internal */
export type LegendColumnRange = LegendColumns & {
	/** The least height of the panel, in px, that the range holds. */
	from: number
	/** The count of rows that `from` holds. */
	fit: number
}

/**
 * The ranges of panel heights in which a column legend keeps one grid
 * ({@link legendColumns}), from `0` up. The server cannot measure the height,
 * so a container query applies the range of the height of the panel. The
 * count of the rows that fit changes only where one more row fits, so the
 * ranges start only at those heights.
 *
 * @param count - The count of the entries.
 * @param rowHeight - The height of one entry.
 * @param gap - The gap between two rows.
 * @param maxColumns - The most columns that the width of the panel holds.
 * @internal
 */
export function legendColumnRanges(
	count: number,
	rowHeight: number,
	gap: number,
	maxColumns: number,
): LegendColumnRange[] {
	const ranges: LegendColumnRange[] = []

	for (let rows = 0; rows <= count; rows++) {
		const from = rows === 0 ? 0 : rows * (rowHeight + gap) - gap

		const grid = legendColumns(count, from, rowHeight, gap, maxColumns)

		const previous = ranges.at(-1)

		if (previous && sameColumns(previous, grid)) continue

		ranges.push({ from, fit: rows, ...grid })
	}

	return ranges
}
