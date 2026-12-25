import { clamp } from '../../utilities/clamp'

/** The four edges of a box, in a frame where the text is upright. */
export type Box = { left: number; top: number; right: number; bottom: number }

/**
 * A run of text on a page: its box, in points, before its turn about the top left corner.
 * `angle` is the turn, in radians.
 *
 * @internal
 */
export type TextRun = { x: number; y: number; width: number; height: number; angle: number }

/** The space that a run takes on each side of its text, in points, along its own axes. */
export type TilePadding = Box

/** The box around the four corners of `run`, in a frame turned by `angle`. */
function frameBox({ x, y, width, height, angle: own }: TextRun, angle: number): Box {
	const across = [0, width, 0, width]

	const down = [0, 0, height, height]

	const xs: number[] = []

	const ys: number[] = []

	for (const [index, along] of across.entries()) {
		const drop = down[index] ?? 0

		const px = x + along * Math.cos(own) - drop * Math.sin(own)

		const py = y + along * Math.sin(own) + drop * Math.cos(own)

		xs.push(px * Math.cos(angle) + py * Math.sin(angle))

		ys.push(py * Math.cos(angle) - px * Math.sin(angle))
	}

	return {
		left: Math.min(...xs),
		top: Math.min(...ys),
		right: Math.max(...xs),
		bottom: Math.max(...ys),
	}
}

/** Swaps the two axes of `box`. */
function flip({ left, top, right, bottom }: Box): Box {
	return { left: top, top: left, right: bottom, bottom: right }
}

/** Two boxes that share less than this, in points, only touch. The turn of a frame rounds. */
const TOUCH = 0.01

/**
 * Makes a search for the boxes that are level with a box.
 *
 * @remarks A drawing can have thousands of runs, so the search looks only at the boxes near the
 * line of the box. It reads the top and the bottom of each box once, and a change of a left or
 * a right edge does not make it stale.
 *
 * @returns A function that gives the indexes in `boxes` of the boxes level with a box, itself
 * included.
 */
function levelSearch(boxes: Box[]): (box: Box) => number[] {
	const order = boxes
		.map(({ top, bottom }, index) => ({ top, bottom, index, lowest: bottom }))
		.sort((a, b) => a.top - b.top)

	// The lowest bottom of each entry and all entries before it, where a search can stop.
	let lowest = Number.NEGATIVE_INFINITY

	for (const entry of order) {
		lowest = Math.max(lowest, entry.bottom)

		entry.lowest = lowest
	}

	return ({ top, bottom }) => {
		let low = 0

		let high = order.length

		// Finds the first entry that starts under the box.
		while (low < high) {
			const middle = (low + high) >> 1

			if ((order[middle]?.top ?? 0) > bottom - TOUCH) high = middle
			else low = middle + 1
		}

		const level: number[] = []

		for (let at = low - 1; at >= 0; at--) {
			const entry = order[at]

			if (!entry || entry.lowest < top + TOUCH) break

			if (entry.bottom >= top + TOUCH) level.push(entry.index)
		}

		return level
	}
}

/**
 * Grows `box` to the left and to the right: by `share` of the gap to the nearest box of `level`,
 * or to the page edge, and at most by `reach`.
 *
 * @param level - The boxes that are level with `box`.
 */
function widen(box: Box, level: Box[], page: Box, share: number, reach: number): Box {
	const before: number[] = []

	const after: number[] = []

	for (const other of level) {
		// A box that starts or ends inside this one is on that side, and leaves no gap there. A
		// box that lies on this one, such as a text that is drawn twice, is on neither side.
		if (other.left < box.left && other.right < box.right) before.push(other.right)
		else if (other.left > box.left && other.right > box.right) after.push(other.left)
	}

	const gapBefore =
		before.length > 0 ? (box.left - Math.max(...before)) * share : box.left - page.left

	const gapAfter =
		after.length > 0 ? (Math.min(...after) - box.right) * share : page.right - box.right

	return {
		...box,
		left: box.left - clamp(gapBefore, 0, reach),
		right: box.right + clamp(gapAfter, 0, reach),
	}
}

/** How far a box grows in each step, as a part of the longer side of the page. */
const STEPS = [1 / 256, 1 / 64, 1 / 16, 1 / 4, 1]

/**
 * The most runs that a page can have to be divided. The time grows with the square of the count:
 * a page of text has about 1,000 runs at most, but a drawing can have many thousands.
 */
const MOST_RUNS = 3000

/** The angle that the most runs have. */
function mainAngle(runs: TextRun[]): number {
	const counts = new Map<number, number>()

	for (const { angle } of runs) counts.set(angle, (counts.get(angle) ?? 0) + 1)

	let main = 0

	let most = 0

	for (const [angle, count] of counts) {
		if (count > most) {
			main = angle

			most = count
		}
	}

	return main
}

/**
 * Divides the clear space of a page among its runs of text, so a point between two runs belongs
 * to one near it.
 *
 * The runs grow on all sides in steps, from a short step to a long one. Each run stops at the
 * middle of the gap to the next run or line, or at the edge of the page. The steps give the
 * space to a run that is near before a run that is far can reach it. Then the runs take the
 * space that is left beside them.
 *
 * @remarks A tile is one box, so in a wide clear space it can take points that are nearer to a
 * different run, such as in a large gap in one of two columns. A tile that stopped there would
 * leave a hole, and a point in a hole has no text near it.
 *
 * Only the runs at the most common angle grow. A run at a different angle, such as a
 * watermark, keeps its box, and the others stop at it. A few small holes can stay between the
 * tiles. A hole takes no selection (the `text` slot of the kata). On a page of more than 3,000
 * runs, no run grows, because the division would block the page.
 *
 * @param runs - The runs that have ink.
 * @param width - The width of the page in points.
 * @param height - The height of the page in points.
 * @returns The padding of each run, in the order of `runs`.
 * @internal
 */
export function tileRuns(runs: TextRun[], width: number, height: number): TilePadding[] {
	if (runs.length > MOST_RUNS) return runs.map(() => ({ left: 0, top: 0, right: 0, bottom: 0 }))

	const angle = mainAngle(runs)

	const page = frameBox({ x: 0, y: 0, width, height, angle: 0 }, angle)

	const ink = runs.map((run) => frameBox(run, angle))

	/**
	 * Widens each box whose run is at the main angle. With `from` as the result, a box sees the
	 * boxes that grew before it.
	 */
	const grow = (
		boxes: Box[],
		from: Box[],
		next: Box[],
		edges: Box,
		share: number,
		reach: number,
	) => {
		const search = levelSearch(boxes)

		for (const [index, box] of boxes.entries()) {
			if (runs[index]?.angle !== angle) continue

			const level = search(box).map((at) => from[at] ?? box)

			next[index] = widen(box, level, edges, share, reach)
		}

		return next
	}

	/** Widens the boxes by at most their half of each gap. */
	const halve = (boxes: Box[], edges: Box, reach: number) =>
		grow(boxes, boxes, [...boxes], edges, 0.5, reach)

	/** Widens the boxes one by one, by the whole of each gap that is left. */
	const fill = (boxes: Box[], edges: Box) => {
		const filled = [...boxes]

		return grow(boxes, filled, filled, edges, 1, Number.POSITIVE_INFINITY)
	}

	const size = Math.max(width, height)

	let tiles = ink

	for (const step of STEPS) {
		const taller = halve(tiles.map(flip), flip(page), size * step).map(flip)

		tiles = halve(taller, page, size * step)
	}

	tiles = fill(fill(tiles.map(flip), flip(page)).map(flip), page)

	return ink.map((box, index) => {
		const tile = tiles[index] ?? box

		return {
			left: box.left - tile.left,
			top: box.top - tile.top,
			right: tile.right - box.right,
			bottom: tile.bottom - box.bottom,
		}
	})
}
