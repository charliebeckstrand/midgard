/**
 * Pure fit math for the stacked legend's row cap: how many entries show before
 * the rest collapse into a `+N` overflow chip. Kept React-free so the packing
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
 * How many entries of a column show before the `+N` chip, given the height of
 * the column. Everything fits (no chip) when the bottom of the last entry is in
 * the column; the full count returns. Otherwise the cut keeps the leading
 * entries that leave room under them for the chip. The chip takes the pitch of
 * one entry. The cut can be `0`, which shows the chip alone.
 *
 * @param bottoms - The bottom edge of each entry, in px from the top of the
 * column, in DOM order.
 * @param height - The height of the column.
 * @internal
 */
export function visibleColumnCount(bottoms: number[], height: number): number {
	const last = bottoms.at(-1)

	if (last === undefined || last <= height) return bottoms.length

	const first = bottoms[0] ?? 0

	const pitch = (bottoms[1] ?? first * 2) - first

	let visible = bottoms.length

	while (visible > 0 && (bottoms[visible - 1] ?? 0) + pitch > height) visible--

	return visible
}
