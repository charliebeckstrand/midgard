import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import { getSlot, renderUI, waitFor } from '../../helpers'

/**
 * The ceiling of a floating sheet, read as the sheet mounts. The panel starts
 * its slide off the screen, so the box gave no inset, and nothing measured it
 * again after the slide. The motion must run, so the file is in this folder.
 */
describe('sheet ceiling through its slide (real browser)', () => {
	// The sheet floats on an inset above `sm`.
	beforeAll(() => page.viewport(1200, 800))

	it('gives the splitter a maximum less the inset, before a resize', async () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel handle aria-label="Details">
					<SheetBody>Body</SheetBody>
				</SheetPanel>
			</Sheet>,
		)

		const panel = await waitFor(() => getSlot(document.body, 'sheet'))

		await waitFor(() => expect(panel.getBoundingClientRect().right).toBeLessThan(1200))

		expect(
			Number(getSlot(document.body, 'sheet-handle').getAttribute('aria-valuemax')),
		).toBeLessThan(100)
	})
})
