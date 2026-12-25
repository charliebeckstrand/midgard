import { beforeAll, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import { renderUI } from '../../helpers'
import { openSearch, whitePage } from '../helpers/pdf-viewer'

beforeAll(() => page.viewport(300, 600))

it('keeps the search panel in a viewport that is narrower than its row', async () => {
	renderUI(
		<PdfViewer
			pages={[{ src: whitePage(), width: 612, height: 792 }]}
			data={[0.1, 0.3].map((y) => ({
				page: 1,
				text: 'Total',
				rect: { x: 0.1, y, width: 0.1, height: 0.03 },
			}))}
		/>,
	)

	// The panel is in a portal.
	const { field, steps } = await openSearch(document.body, 'total')

	expect(field.getBoundingClientRect().left).toBeGreaterThanOrEqual(0)

	for (const step of steps) expect(step.getBoundingClientRect().right).toBeLessThanOrEqual(300)
})
