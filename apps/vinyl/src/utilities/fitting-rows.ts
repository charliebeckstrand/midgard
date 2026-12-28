/**
 * How many of the rows with these heights fit in `room`. When some do not fit,
 * the button that shows them takes the room of one line, which is the height of
 * the lowest row. At least one row shows.
 */
export function fittingRows(heights: readonly number[], room: number): number {
	const total = heights.reduce((sum, height) => sum + height, 0)

	if (total <= room) return heights.length

	let left = room - Math.min(...heights)

	const cut = heights.findIndex((height) => {
		left -= height

		return left < 0
	})

	return Math.max(cut, 1)
}
