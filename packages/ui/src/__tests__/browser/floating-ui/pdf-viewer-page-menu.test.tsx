import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import { present, renderUI, screen, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { whitePage } from '../helpers/pdf-viewer'

/** The page picker is narrow, so its list is wider than it on both sides. */
it('centers the list of pages under the page picker', async () => {
	renderUI(
		<div style={{ paddingInlineStart: '100px' }}>
			<PdfViewer pages={[{ src: whitePage(), width: 612, height: 792 }]} />
		</div>,
	)

	const picker = await screen.findByLabelText('Current page')

	const frame = present(picker.closest('[data-slot="listbox"]'), 'the frame of the picker')

	await userEvent.click(picker)

	const list = await screen.findByRole('listbox')

	await waitFor(() => expect(getCenter(list).x).toBeNear(getCenter(frame).x, PIXEL))

	expect(list.getBoundingClientRect().left).toBeLessThan(frame.getBoundingClientRect().left)
})
