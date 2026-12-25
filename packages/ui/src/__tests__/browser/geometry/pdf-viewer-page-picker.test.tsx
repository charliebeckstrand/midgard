import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import { present, renderUI, screen } from '../../helpers'
import { whitePage } from '../helpers/pdf-viewer'

/**
 * The page picker of the toolbar reads as text, "1 / 4", and not as a field. It draws no border
 * and no fill, and it is as wide as its number and its glyph. A bare control draws no focus ring,
 * so the picker must draw one for the keyboard.
 */
describe('PdfViewer page picker (real browser)', () => {
	it('draws no frame, is as wide as its content, and shows the focus of the keyboard', async () => {
		renderUI(<PdfViewer pages={[{ src: whitePage(), width: 612, height: 792 }]} />)

		const picker = await screen.findByLabelText('Current page')

		const frame = present(picker.closest('[data-slot="listbox"]'), 'the frame of the picker')

		const style = getComputedStyle(frame)

		expect(style.borderTopColor === 'rgba(0, 0, 0, 0)' || style.borderTopWidth === '0px').toBe(true)

		expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')

		expect(style.boxShadow).toBe('none')

		// One digit and a glyph. The framed control was 61 px wide.
		expect(frame.getBoundingClientRect().width).toBeLessThan(48)

		expect(style.outlineStyle).toBe('none')

		while (document.activeElement !== picker) {
			await userEvent.keyboard(document.activeElement === document.body ? '{Tab}' : '{ArrowRight}')
		}

		expect(style.outlineStyle).toBe('solid')

		expect(style.outlineWidth).toBe('2px')
	})
})
