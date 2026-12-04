import { describe, expect, it } from 'vitest'
import { PdfViewer, type PdfViewerHighlight } from '../../../components/pdf-viewer'
import { contrastRatio, WCAG_NON_TEXT } from '../../../utilities/contrast'
import { allBySlot, bySlot, noop, renderUI, setupUser, waitFor, within } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'

/**
 * The marks over the page of a PdfViewer under forced colors: the highlighted regions and the
 * matches of the search. Forced colors do not change an image, so the page stays white paper in
 * each palette. A mark with only a `CanvasText` edge was white on that white page in a dark
 * palette, and the rest, the selected, and the current marks all disappeared. Each mark must
 * keep an edge with 3:1 against the page, and no fill or border over the ink that it marks. The selected
 * region and the current match must keep a heavier edge than the other marks.
 */

/** The white page of the viewer, as an image that forced colors do not change. */
function whitePage(): string {
	const canvas = document.createElement('canvas')

	canvas.width = 612

	canvas.height = 792

	const context = canvas.getContext('2d')

	if (!context) throw new Error('expected a 2D context')

	context.fillStyle = '#ffffff'

	context.fillRect(0, 0, canvas.width, canvas.height)

	return canvas.toDataURL('image/png')
}

const PAPER = 'rgb(255, 255, 255)'

const highlights: PdfViewerHighlight[] = [
	{
		id: 'number',
		page: 1,
		label: 'Invoice number',
		rect: { x: 0.1, y: 0.1, width: 0.4, height: 0.04 },
	},
	{ id: 'total', page: 1, label: 'Total', rect: { x: 0.1, y: 0.3, width: 0.4, height: 0.04 } },
]

/** A band of the edge of a mark that the page shows: its color and its width in pixels. */
type Stroke = { tone: string; width: number }

/** The width of a stroke of `style`, or 0 when its style is `none`. */
function strokeWidth(style: string, width: string): number {
	return style === 'none' ? 0 : Number.parseFloat(width)
}

/**
 * The strokes of the edge of `mark` that paint on the page: the outline, and the part of the
 * border that the outline does not cover. An outline with a negative offset goes inside the box
 * and covers the outer pixels of the border.
 */
function paintedStrokes(mark: Element): Stroke[] {
	const style = getComputedStyle(mark)

	const outline = strokeWidth(style.outlineStyle, style.outlineWidth)

	const border = strokeWidth(style.borderTopStyle, style.borderTopWidth)

	const offset = outline > 0 ? Number.parseFloat(style.outlineOffset) : 0

	// The outline paints from `offset` to `offset + outline`, and the border from `-border` to 0.
	const covered = Math.max(0, Math.min(offset + outline, 0) - Math.max(offset, -border))

	return [
		{ tone: style.outlineColor, width: outline },
		{ tone: style.borderTopColor, width: border - covered },
	].filter((stroke) => stroke.width > 0)
}

/** The width in pixels of the edge of `mark` that shows on the page with 3:1. */
function visibleEdge(mark: Element): number {
	return paintedStrokes(mark)
		.filter((stroke) => contrastRatio(stroke.tone, PAPER) >= WCAG_NON_TEXT)
		.reduce((sum, stroke) => sum + stroke.width, 0)
}

/** The rounding of a box that the browser lays out at a fraction of a pixel. */
const SUBPIXEL = 0.5

/**
 * Whether the inside of the border of `mark` covers the rect that the mark marks: the box that
 * its percentages give in its layer. The border is opaque, so a border over that rect hides the
 * ink of the page under it.
 */
function clearsInk(mark: HTMLElement): boolean {
	const layer = mark.parentElement

	if (!layer) throw new Error('expected the layer of the mark')

	const area = layer.getBoundingClientRect()

	// The layer can scale the page, and the scale reaches the border of the mark too.
	const scale = area.width / layer.offsetWidth

	const fraction = (value: string) => Number.parseFloat(value) / 100

	const left = area.left + fraction(mark.style.left) * area.width

	const top = area.top + fraction(mark.style.top) * area.height

	const right = left + fraction(mark.style.width) * area.width

	const bottom = top + fraction(mark.style.height) * area.height

	const box = mark.getBoundingClientRect()

	const border = Number.parseFloat(getComputedStyle(mark).borderTopWidth) * scale

	return (
		box.left + border <= left + SUBPIXEL &&
		box.top + border <= top + SUBPIXEL &&
		box.right - border >= right - SUBPIXEL &&
		box.bottom - border >= bottom - SUBPIXEL
	)
}

/** Whether the computed background of `mark` paints nothing. */
function paintsNoFill(mark: Element): boolean {
	const fill = getComputedStyle(mark).backgroundColor

	return fill === 'transparent' || /^rgba\(.*,\s*0(?:\.0+)?\)$/.test(fill)
}

describe('PdfViewer marks under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('keeps an edge on the white page for each region, heavier when selected', async () => {
			const { container } = renderUI(
				<PdfViewer
					pages={[{ src: whitePage(), width: 612, height: 792 }]}
					highlights={highlights}
					activeHighlightId="total"
					onActiveHighlightIdChange={noop}
				/>,
			)

			await waitFor(() => expect(allBySlot(container, 'pdf-viewer-highlights')).toHaveLength(1))

			const rest = within(container).getByRole('button', { name: 'Invoice number' })

			const selected = within(container).getByRole('button', { name: 'Total' })

			for (const region of [rest, selected]) {
				expect(visibleEdge(region), region.getAttribute('aria-label') ?? '').toBeGreaterThan(0)

				expect(paintsNoFill(region)).toBe(true)

				expect(clearsInk(region)).toBe(true)
			}

			expect(visibleEdge(selected)).toBeGreaterThan(visibleEdge(rest))
		})

		it('keeps an edge on the white page for each match of the search, heavier when current', async () => {
			const { container } = renderUI(
				<PdfViewer
					pages={[{ src: whitePage(), width: 612, height: 792 }]}
					data={[
						{ page: 1, text: 'Total', rect: { x: 0.1, y: 0.1, width: 0.1, height: 0.03 } },
						{ page: 1, text: 'Total', rect: { x: 0.1, y: 0.3, width: 0.1, height: 0.03 } },
					]}
				/>,
			)

			const user = setupUser()

			const trigger = await waitFor(() => {
				const found = bySlot(container, 'pdf-viewer-search-trigger')

				if (!found) throw new Error('no search trigger')

				return found
			})

			await user.click(trigger)

			await user.keyboard('total')

			await waitFor(() => expect(allBySlot(container, 'pdf-viewer-search-hits')).toHaveLength(1))

			const hits = [...container.querySelectorAll('[data-slot="pdf-viewer-search-hits"] span')]

			expect(hits).toHaveLength(2)

			for (const hit of hits) {
				expect(visibleEdge(hit)).toBeGreaterThan(0)

				expect(paintsNoFill(hit)).toBe(true)

				expect(clearsInk(hit as HTMLElement)).toBe(true)
			}

			const current = hits.filter((hit) => hit.hasAttribute('data-current'))

			const other = hits.filter((hit) => !hit.hasAttribute('data-current'))

			expect(current).toHaveLength(1)

			expect(visibleEdge(current[0] as Element)).toBeGreaterThan(visibleEdge(other[0] as Element))
		})
	})
})
