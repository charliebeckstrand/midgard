/*
 * The shapes of the colors on a disc, as SVG paths in a drawing of 100 units.
 * A press pushes the vinyl from the center to the edge, so each shape runs along
 * a radius. The shapes come from fixed steps and not from chance, so the server
 * and the browser draw the same ones.
 */

const CENTER = 50

/** The place at a part of a full turn, and at a distance from the center. */
function place(turn: number, reach: number): string {
	const angle = turn * 2 * Math.PI

	return [Math.sin(angle), -Math.cos(angle)]
		.map((side) => (CENTER + side * reach).toFixed(1))
		.join(' ')
}

/** The part of `step * index` after the point. A step with no short period spreads its values evenly. */
const spread = (step: number, index: number) => (step * index) % 1

/** Enough drops to cover each part of the disc, with most of the color under them on view. */
const DROPS = 84

/** One drop: an ellipse whose length is on the radius. A few drops are large, and most are specks. */
function dropPath(index: number): string {
	const turn = spread(0.7549, index)

	const size = 0.5 + 2.4 * spread(0.6181, index) ** 4

	const reach = 15 + 32 * Math.sqrt(spread(0.5698, index))

	const [start, end] = [place(turn, reach - size * 1.7), place(turn, reach + size * 1.7)]

	const arc = `A${size.toFixed(1)} ${(size * 1.7).toFixed(1)} ${Math.round(turn * 360)} 1 1`

	return `M${start}${arc} ${end}${arc} ${start}Z`
}

/** The drops of color `color` of a splatter with `colors` colors. */
export function splatterPath(color: number, colors: number): string {
	return Array.from({ length: DROPS }, (_, index) => index)
		.filter((index) => index % colors === color)
		.map(dropPath)
		.join('')
}

/** Enough streams to cover about half of the disc, so the color under them stays its main color. */
const STREAMS = 14

/** The distances from the center at which a stream has a point on each of its sides. The last one is past the edge. */
const REACHES = Array.from({ length: 13 }, (_, index) => 8 + index * 4)

/** A closed curve that each point pulls to itself, so the curve has no corner. */
function curvePath(points: readonly [turn: number, reach: number][]): string {
	const pulls = points.map(([turn, reach], index) => {
		const [nextTurn, nextReach] = points[(index + 1) % points.length] ?? [turn, reach]

		return `${place(turn, reach)} ${place((turn + nextTurn) / 2, (reach + nextReach) / 2)}`
	})

	const [turn = 0, reach = 0] = points.at(-1) ?? []

	return `M${place(turn, reach)}Q${pulls.join('Q')}Z`
}

/** One stream of a swirl: a band from the label to the edge, which bends and changes its width. */
function streamPath(index: number): string {
	const phase = spread(0.6181, index) * 2 * Math.PI

	const side = (direction: 1 | -1) =>
		REACHES.map((reach): [number, number] => {
			const bend = 0.05 * Math.sin(reach / 7 + phase) + 0.02 * Math.sin(reach / 3 + phase * 2)

			const width = 0.004 + 0.014 * (1 + Math.sin(reach / 5 + phase * 3 + direction))

			return [index / STREAMS + bend + direction * width, reach]
		})

	return curvePath([...side(1), ...side(-1).reverse()])
}

/** The streams of color `color` of a swirl with `colors` colors over the color of the disc. */
export function swirlPath(color: number, colors: number): string {
	return Array.from({ length: STREAMS }, (_, index) => index)
		.filter((index) => index % colors === color)
		.map(streamPath)
		.join('')
}
