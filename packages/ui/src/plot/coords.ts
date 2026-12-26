/**
 * The points of the chart and the map, and the coordinate formatting of the SVG
 * paths of the chart, independent of React and styling.
 */

/** A point in `viewBox` user units, structurally shared with the frame's anchors. @internal */
export type Vec = { x: number; y: number }

/**
 * Rounds a frame ordinate to three decimals. Each writer of a mark coordinate
 * in the chart reads this one rule, so no two writers can settle on different
 * precision. The marks of a map have a finer rule, because a map zooms
 * (`roundFrame`), and its regions have a coarser one.
 *
 * The prepaint writes each length at the precision of its fit, so the edge of
 * a measured path differs from the prepaint edge by at most the precision of
 * this rule. Chromium shades a curved edge in rows of a quarter pixel. A
 * coarser rule moves more measured edges across a row boundary that the
 * prepaint edge does not cross, and changes the shade of a row of pixels.
 *
 * @internal
 */
export function round(value: number): number {
	return Math.round(value * 1000) / 1000
}

/**
 * Formats a coordinate for a path `d`, rounded to sub-pixel precision
 * ({@link round}). A raw projected coordinate carries full float precision, up
 * to seventeen digits.
 * At ten thousand points those digits are the path string: hundreds of
 * kilobytes the geometry builds, React commits, and the browser reparses and
 * rasterizes. Three decimals sit well under one device pixel at any real chart
 * size, so the rounding never shows. The string it produces is a fraction of
 * the size. An integer coordinate round-trips to its own digits
 * (`12` → `'12'`), so a whole-number fixture reads unchanged.
 *
 * @internal
 */
export function coord(value: number): string {
	return String(round(value))
}

/**
 * The SVG path of a set of discs of radius `r`, in one string. Each disc is a
 * closed subfigure of two half arcs around its center, so a stroke rings it
 * with a join, as a circle does. The arcs read only the radius, so they format
 * once. One path per group draws a few hundred seats, or a layer of scatter
 * points, as one node.
 *
 * @internal
 */
export function discsPath(points: readonly Vec[], r: number): string {
	const radius = coord(r)

	const arcs = `a${radius} ${radius} 0 1 0 ${coord(2 * r)} 0a${radius} ${radius} 0 1 0 ${coord(-2 * r)} 0Z`

	let d = ''

	for (const point of points) d += `M${coord(point.x - r)} ${coord(point.y)}${arcs}`

	return d
}

/**
 * Whether two hover points coincide, so a redundant hover write can bail. The
 * chart, heatmap, and map hovers share it.
 *
 * @internal
 */
export function samePoint(a: Vec | null, b: Vec | null): boolean {
	return a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y)
}
