import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import { frames } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { openSheet } from '../helpers/open-sheet'

/** The width that the owner of the sheet gives in `style`, in pixels. */
const OWNER_WIDTH = 400

/**
 * Real-browser check of a click on the resize grip of a sheet. A click does not
 * move the pointer, so the sheet keeps the width that it had before the press.
 * The press writes its own width to the panel, and the release must put back
 * the width of the owner. jsdom lays nothing out, so only a real browser shows
 * it.
 */
describe('sheet resize click (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	it('keeps the width of the owner after a click of the grip', async () => {
		const { panel, dragBy } = await openSheet(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel handle side="right" style={{ width: OWNER_WIDTH }} aria-label="Sized">
					<SheetBody>Body</SheetBody>
				</SheetPanel>
			</Sheet>,
		)

		expect(panel.getBoundingClientRect().width).toBeNear(OWNER_WIDTH, HALF_PIXEL)

		const held = await dragBy(0, 0)

		await held.release()

		await frames()

		expect(panel.getBoundingClientRect().width).toBeNear(OWNER_WIDTH, HALF_PIXEL)
	})
})
