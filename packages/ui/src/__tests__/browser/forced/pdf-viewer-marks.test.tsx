import { describe, expect, it } from 'vitest'
import { PdfViewer, type PdfViewerHighlight } from '../../../components/pdf-viewer'
import { contrastRatio, WCAG_NON_TEXT } from '../../../utilities/contrast'
import { allBySlot, bySlot, noop, renderUI, setupUser, waitFor } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'

/**
 * The marks over the page of a PdfViewer under forced colors: the highlighted regions and the
 * matches of the search. Forced colors do not change an image, so the page stays white paper in
 * each palette. A mark with only a `CanvasText` edge was white on that white page in a dark
 * palette, and the rest, the selected, and the current marks all disappeared. Each mark must
 * keep an edge with 3:1 against the page, and no fill that fades the ink under it.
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

/** The tones of the edge of `mark`: its outline and its border, where each paints. */
function edgeTones(mark: Element): string[] {
	const style = getComputedStyle(mark)

	const tones: string[] = []

	if (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) {
		tones.push(style.outlineColor)
	}

	if (style.borderTopStyle !== 'none' && Number.parseFloat(style.borderTopWidth) > 0) {
		tones.push(style.borderTopColor)
	}

	return tones
}

/** Whether the computed background of `mark` paints nothing. */
function paintsNoFill(mark: Element): boolean {
	const fill = getComputedStyle(mark).backgroundColor

	return fill === 'transparent' || /,\s*0\)$/.test(fill)
}

/** The highest contrast of the tones of the edge of `mark` against the page. */
function edgeContrast(mark: Element): number {
	return Math.max(0, ...edgeTones(mark).map((tone) => contrastRatio(tone, PAPER)))
}

describe('PdfViewer marks under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('keeps an edge on the white page for each region, at rest and selected', async () => {
			const { container } = renderUI(
				<PdfViewer
					pages={[{ src: whitePage(), width: 612, height: 792 }]}
					highlights={highlights}
					activeHighlightId="total"
					onActiveHighlightIdChange={noop}
				/>,
			)

			await waitFor(() => expect(allBySlot(container, 'pdf-viewer-highlights')).toHaveLength(1))

			const regions = [...container.querySelectorAll('[data-slot="pdf-viewer-highlights"] button')]

			expect(regions).toHaveLength(2)

			for (const region of regions) {
				expect(
					edgeContrast(region),
					region.getAttribute('aria-label') ?? '',
				).toBeGreaterThanOrEqual(WCAG_NON_TEXT)

				expect(paintsNoFill(region)).toBe(true)
			}
		})

		it('keeps an edge on the white page for each match of the search', async () => {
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
				expect(edgeContrast(hit)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)

				expect(paintsNoFill(hit)).toBe(true)
			}
		})
	})
})
