import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import { getSlot, present, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { openSearch, whitePage } from '../helpers/pdf-viewer'
import { holdRootClass } from '../helpers/root-state'

/**
 * The row of the search panel of a PdfViewer: the field, the position of the current match, and
 * the two steps. The reader sees the position between the edge of the field and the glyph of the
 * first step, so the two spaces must be equal. The position was 4 px from the field and 18 px from
 * the glyph.
 *
 * The two steps touch, so their glyphs are near, and their hit areas meet at the edge between the
 * two buttons. With a gap between the steps, the hit area of each step took the 44 px floor of a
 * coarse pointer in the portal of the panel, and the two overlapped. No instance of the browser
 * suite can show that defect, because the mocked panel renders in the toolbar, and the touch gap
 * of the toolbar caps the hit areas. Thus the last check reads the touch gap that the steps set.
 */

/**
 * The difference in px that the two spaces can have. The box of the text includes the side
 * bearings of its digits, and the box of the path of the glyph does not include its stroke.
 */
const TOLERANCE = 3

/** The box of the text of `el`, not of its padding. */
function textBox(el: HTMLElement): DOMRect {
	const range = document.createRange()

	range.selectNodeContents(el)

	return range.getBoundingClientRect()
}

/** The box of the ink of the glyph of `button`. */
function glyphBox(button: HTMLElement): DOMRect {
	const path = button.querySelector('svg path')

	if (!path) throw new Error('expected the glyph of the step')

	return path.getBoundingClientRect()
}

describe('PdfViewer search bar (real browser)', () => {
	it('puts the position at the same space from the field and from the first step', async () => {
		const { container } = renderUI(
			<PdfViewer
				pages={[{ src: whitePage(), width: 612, height: 792 }]}
				// Two matches, because one match has no steps.
				data={[0.1, 0.3].map((y) => ({
					page: 1,
					text: 'Total',
					rect: { x: 0.1, y, width: 0.1, height: 0.03 },
				}))}
			/>,
		)

		const { field, status, steps } = await openSearch(container, 'total')

		const [previous, next] = steps

		if (!previous || !next) throw new Error('expected the two steps')

		const text = textBox(status)

		const fromField = text.left - field.getBoundingClientRect().right

		const toStep = glyphBox(previous).left - text.right

		expect(fromField, `${fromField} from the field, ${toStep} to the step`).toBeNear(
			toStep,
			TOLERANCE,
		)

		// The position stays on one line, its digits keep one width, and a drag does not select it.
		const style = getComputedStyle(status)

		expect(style.whiteSpace).toBe('nowrap')

		expect(style.fontVariantNumeric).toBe('tabular-nums')

		expect(style.userSelect).toBe('none')

		// The floor of a step for a mouse: a bare button is only 22 px.
		expect(previous.getBoundingClientRect()).toMatchObject({ width: 26, height: 26 })

		// The steps touch.
		expect(next.getBoundingClientRect().left).toBe(previous.getBoundingClientRect().right)

		// The glyphs read as one pair: the space between them is at most 2.5 times a glyph.
		const glyph = glyphBox(previous)

		expect(glyphBox(next).left - glyph.right).toBeLessThanOrEqual(glyph.width * 2.5)

		// No space between the steps gives a hit area room to grow.
		expect(getComputedStyle(next).getPropertyValue('--touch-target-gap-x')).toBe('0px')
	})

	it.each(['light', 'dark'])(
		'mutes the other step while the pointer is on one, in %s',
		async (mode) => {
			if (mode === 'dark') holdRootClass('dark')

			const { container } = renderUI(
				<PdfViewer
					pages={[{ src: whitePage(), width: 612, height: 792 }]}
					data={[0.1, 0.3].map((y) => ({
						page: 1,
						text: 'Total',
						rect: { x: 0.1, y, width: 0.1, height: 0.03 },
					}))}
				/>,
			)

			const { field, status, steps } = await openSearch(container, 'total')

			const [previous, next] = steps

			if (!previous || !next) throw new Error('expected the two steps')

			const colors = () => [previous, next].map((step) => getComputedStyle(step).color)

			const strong = getComputedStyle(getSlot(container, 'pdf-viewer-search')).color

			// The position has the muted color.
			const muted = getComputedStyle(status).color

			await userEvent.hover(field)

			expect(colors()).toEqual([strong, strong])

			await userEvent.hover(next)

			expect(colors()).toEqual([muted, strong])

			await userEvent.hover(previous)

			expect(colors()).toEqual([strong, muted])

			// No wash: only the color shows the hover.
			expect(getComputedStyle(previous).backgroundColor).toBe('rgba(0, 0, 0, 0)')
		},
	)

	it('gives the field the whole row before a query', async () => {
		const { container } = renderUI(
			<PdfViewer
				pages={[{ src: whitePage(), width: 612, height: 792 }]}
				data={[{ page: 1, text: 'Total', rect: { x: 0.1, y: 0.1, width: 0.1, height: 0.03 } }]}
			/>,
		)

		await userEvent.click(getSlot(container, 'pdf-viewer-search-trigger'))

		const field = await waitFor(() =>
			getSlot(getSlot(container, 'pdf-viewer-search'), 'control-frame'),
		)

		const row = present(
			getSlot(container, 'pdf-viewer-search-status').parentElement?.parentElement,
			'the row',
		)

		expect(field.getBoundingClientRect().right).toBeNear(
			row.getBoundingClientRect().right,
			HALF_PIXEL,
		)
	})
})
