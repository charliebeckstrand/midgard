import { expect, it } from 'vitest'
import { PdfViewer } from '../../../components/pdf-viewer'
import { present, renderUI, screen } from '../../helpers'
import { whitePage } from '../helpers/pdf-viewer'

/**
 * The page picker of the PdfViewer toolbar is a bare control one line high. On a touch screen, its
 * frame takes the 44 px floor, and the toolbar does not grow with it.
 */
it('gives the page picker the touch floor, and keeps the height of the toolbar', async () => {
	renderUI(<PdfViewer pages={[{ src: whitePage(), width: 612, height: 792 }]} />)

	const picker = await screen.findByLabelText('Current page')

	// The frame takes the press, so the glyph opens the pages too.
	const frame = present(picker.closest('[data-slot="control-frame"]'), 'the frame of the picker')

	expect(frame.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

	const group = present(picker.closest('[data-slot="toolbar-group"]'), 'the group of the picker')

	const button = screen.getByRole('button', { name: 'Rotate' })

	expect(group.getBoundingClientRect().height).toBeLessThanOrEqual(
		button.getBoundingClientRect().height,
	)
})
