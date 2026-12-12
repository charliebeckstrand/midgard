import type { PdfViewerHighlightRect, PdfViewerHighlightUnit, PdfViewerPage } from './types'

/** PDF user-space units per inch. A point is 1/72", by definition of the PDF coordinate system. */
const POINTS_PER_INCH = 72

/**
 * Converts one region's box into fractions of the page.
 *
 * @param rect - The region's box, in `unit`.
 * @param unit - What `rect` is expressed in.
 * @param page - The page the region sits on; supplies the divisor for a physical unit.
 * @returns The box in `[0, 1]` page fractions. It returns `null` when `unit` is
 * physical and the page carries no extent to divide by. The caller then renders
 * nothing rather than guessing a page size.
 * @remarks A `'fraction'` rect is returned as-is, identity included: the canonical path
 * allocates nothing.
 *
 * Pure, and exported for that reason: it is the one seam where this arithmetic is
 * provable without a measured DOM, which jsdom cannot give.
 *
 * @internal
 */
export function toFractionRect(
	rect: PdfViewerHighlightRect,
	unit: PdfViewerHighlightUnit,
	page: PdfViewerPage | undefined,
): PdfViewerHighlightRect | null {
	if (unit === 'fraction') return rect

	const { pointWidth, pointHeight } = page ?? {}

	if (!pointWidth || !pointHeight) return null

	const widthInInches = pointWidth / POINTS_PER_INCH
	const heightInInches = pointHeight / POINTS_PER_INCH

	return {
		x: rect.x / widthInInches,
		y: rect.y / heightInInches,
		width: rect.width / widthInInches,
		height: rect.height / heightInInches,
	}
}

/**
 * The position of a box of the page on a layer that is the twin of the page
 * image, in percentages of the layer. The browser then rescales the box on a
 * zoom change with no React work. A highlight region and a search match both
 * take it.
 *
 * @internal
 */
export function rectStyle({ x, y, width, height }: PdfViewerHighlightRect) {
	return {
		left: `${x * 100}%`,
		top: `${y * 100}%`,
		width: `${width * 100}%`,
		height: `${height * 100}%`,
	}
}
