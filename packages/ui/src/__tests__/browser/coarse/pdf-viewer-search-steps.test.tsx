import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import { getSlot, renderUI } from '../../helpers'
import { openSearch, whitePage } from '../helpers/pdf-viewer'

/** A tap can leave `:hover` on a step, and the other step must not look disabled after it. */
it('keeps both search steps strong on a device with no hover', async () => {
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

	const { steps } = await openSearch(container, 'total')

	const [previous, next] = steps

	if (!previous || !next) throw new Error('expected the two steps')

	await userEvent.hover(next)

	expect(next.matches(':hover')).toBe(true)

	const strong = getComputedStyle(getSlot(document.body, 'pdf-viewer-search')).color

	expect([previous, next].map((step) => getComputedStyle(step).color)).toEqual([strong, strong])
})
