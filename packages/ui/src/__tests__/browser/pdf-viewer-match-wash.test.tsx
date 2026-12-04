import { describe, expect, it } from 'vitest'
import { PdfViewer } from '../../components/pdf-viewer'
import { contrastRatio, WCAG_AA_TEXT, WCAG_NON_TEXT } from '../../utilities/contrast'
import { allBySlot, bySlot, renderUI, setupUser, waitFor } from '../helpers'
import { whitePage } from './helpers/pdf-viewer'

/**
 * The marks of the search on the page of a PdfViewer, in the author colors. A match is a wash
 * over the ink of the page. The wash of the current match was twice as heavy, and it left gray
 * ink under 3:1. Each wash must keep the ink of body text legible, and the current match must
 * show with a bar under it that has 3:1 against the page.
 */

const PAPER = 'rgb(255, 255, 255)'

/** Gray ink of body text at 7:1 on the paper: the lightest ink that the wash must keep at 4.5:1. */
const INK = 'rgb(89, 89, 89)'

const COLORS = ['zinc', 'red', 'amber', 'green', 'blue'] as const

/** The color that `fill` paints over the paper, as the browser blends it. */
function paintedOnPaper(fill: string): string {
	const canvas = document.createElement('canvas')

	canvas.width = 1

	canvas.height = 1

	const context = canvas.getContext('2d')

	if (!context) throw new Error('expected a 2D context')

	context.fillStyle = PAPER

	context.fillRect(0, 0, 1, 1)

	context.fillStyle = fill

	context.fillRect(0, 0, 1, 1)

	const [red, green, blue] = context.getImageData(0, 0, 1, 1).data

	return `rgb(${red}, ${green}, ${blue})`
}

/** The bar under `mark`: its `::after` box, when it paints. */
function barColor(mark: Element): string | null {
	const style = getComputedStyle(mark, '::after')

	if (style.content === 'none' || Number.parseFloat(style.height) <= 0) return null

	return paintedOnPaper(style.backgroundColor)
}

describe('PdfViewer search marks (real browser)', () => {
	it('uses an ink of 7:1 on the paper', () => {
		expect(contrastRatio(INK, PAPER)).toBeGreaterThanOrEqual(7)
	})

	for (const color of COLORS) {
		it(`keeps the ink legible under each ${color} match, and marks the current one with a bar`, async () => {
			const { container } = renderUI(
				<PdfViewer
					pages={[{ src: whitePage(), width: 612, height: 792 }]}
					data={[
						{ page: 1, text: 'Total', rect: { x: 0.1, y: 0.1, width: 0.1, height: 0.03 } },
						{ page: 1, text: 'Total', rect: { x: 0.1, y: 0.3, width: 0.1, height: 0.03 } },
					]}
					search={{ highlight: { color } }}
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
				const wash = paintedOnPaper(getComputedStyle(hit).backgroundColor)

				expect(contrastRatio(INK, wash), wash).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
			}

			const current = hits.filter((hit) => hit.hasAttribute('data-current'))

			const other = hits.filter((hit) => !hit.hasAttribute('data-current'))

			expect(current).toHaveLength(1)

			const bar = barColor(current[0] as Element)

			expect(bar).not.toBeNull()

			expect(contrastRatio(bar ?? PAPER, PAPER)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)

			// The reveal of a match scrolls its box and its scroll margin into view, so the margin
			// must hold the bar, which is under the box. A turned page puts the bar on another side
			// of the screen, and the reveal adds each margin on the screen axes, so each side holds it.
			const after = getComputedStyle(current[0] as Element, '::after')

			const style = getComputedStyle(current[0] as Element)

			for (const side of [
				style.scrollMarginTop,
				style.scrollMarginRight,
				style.scrollMarginBottom,
				style.scrollMarginLeft,
			]) {
				expect(Number.parseFloat(side)).toBeGreaterThanOrEqual(Number.parseFloat(after.height))
			}

			expect(barColor(other[0] as Element)).toBeNull()
		})
	}
})
