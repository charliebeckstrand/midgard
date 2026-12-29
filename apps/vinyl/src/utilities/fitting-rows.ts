/**
 * The fewest rows that spread over the height of the cover when each one fits.
 * The gaps of a shorter list, such as the tracks of a single, would be too large.
 */
export const MIN_SPREAD = 5

/**
 * How many of the rows with these heights fit in `room`. When some do not fit,
 * the button that shows them takes `button` of it. The first row always shows, also
 * when it is higher than the room, because a button alone tells nothing of the list.
 * A press that shows only one more row is not worth a button, so then each row
 * shows, and the last one can go past the room.
 */
export function fittingRows(heights: readonly number[], room: number, button: number): number {
	const total = heights.reduce((sum, height) => sum + height, 0)

	if (total <= room) return heights.length

	let left = room - button

	const cut = heights.findIndex((height) => {
		left -= height

		return left < 0
	})

	const count = Math.max(cut, 1)

	return count === heights.length - 1 ? heights.length : count
}

/**
 * The least space on each side of the divider between two facts, in pixels. With less, the
 * divider touches the letters that go below the line, and the rows read as one text.
 */
const MIN_PAD = 4

/** The width of that divider, in pixels. */
const RULE = 1

/** What {@link spreadRows} gives. */
export type RowSpread = {
	/** How many rows show. */
	count: number
	/** The space on each side of each divider, in pixels, or `undefined` for that of the list. */
	pad?: number
}

/**
 * The space that puts the last of the rows with these heights at the end of
 * `room`, with a divider between each two. When the rows do not fit with the
 * least space, the last two or more go behind a button that takes `button` of
 * the room. The first two rows always show, also when they go past the room, because one
 * row over a button does not read as a list.
 */
export function spreadRows(heights: readonly number[], room: number, button: number): RowSpread {
	if (heights.length < MIN_SPREAD) return { count: heights.length }

	/** The space between the first `count` rows, when the last of them ends at `end`. */
	const getPad = (count: number, end: number) => {
		const total = heights.slice(0, count).reduce((sum, height) => sum + height + RULE, -RULE)

		return (end - total) / (2 * (count - 1))
	}

	const pad = getPad(heights.length, room)

	if (pad >= MIN_PAD) return { count: heights.length, pad }

	let count = heights.length - 2

	while (count > 2 && getPad(count, room - button) < MIN_PAD) count--

	return { count, pad: Math.max(getPad(count, room - button), MIN_PAD) }
}
