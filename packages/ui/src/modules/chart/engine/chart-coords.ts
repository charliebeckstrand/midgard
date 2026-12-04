/**
 * Coordinate formatting for the charts' SVG path strings. Kept beside the
 * geometry cores so every `d`-builder rounds the same way, independent of
 * React and styling.
 */

import type { Vec } from './chart-orientation'

/**
 * Rounds a frame ordinate to three decimals. Each writer of a mark coordinate
 * in the chart and the map reads this one rule, so no two writers can settle on
 * different precision. The map regions have a coarser rule of their own.
 *
 * The prepaint writes the px of each length in CSS through this rule, so the
 * prepaint and the measured drawing have one precision. Chromium shades a
 * curved edge in rows of a quarter pixel. A measured edge that rounds more
 * coarsely than the prepaint edge can go across a row boundary that the
 * prepaint edge does not, and change the shade of a row of pixels. The CSS
 * adds the shares of the box to the rounded px, so the two edges can still
 * differ by the precision of this rule.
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
