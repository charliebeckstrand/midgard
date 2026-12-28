/**
 * How many of the rows with these heights fit in `room`. When some do not fit,
 * the button that shows them takes `button` of it. The first row always shows, also
 * when it is higher than the room, because a button alone tells nothing of the list.
 */
export function fittingRows(heights: readonly number[], room: number, button: number): number {
	const total = heights.reduce((sum, height) => sum + height, 0)

	if (total <= room) return heights.length

	let left = room - button

	const cut = heights.findIndex((height) => {
		left -= height

		return left < 0
	})

	return Math.max(cut, 1)
}
