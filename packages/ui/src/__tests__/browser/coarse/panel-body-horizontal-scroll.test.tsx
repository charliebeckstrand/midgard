import { describe, expect, it } from 'vitest'
import { Drawer, DrawerBody, DrawerPanel } from '../../../components/drawer'
import { Field, Label } from '../../../components/fieldset'
import { FileUploadInput } from '../../../components/file-upload'
import { frames, getSlot, renderUI } from '../../helpers'

/**
 * The body of a panel never scrolls on the horizontal axis.
 *
 * On a phone, the body of a form drawer scrolled a few pixels to the side.
 * The 44px hit area of the small Browse files button went past the edge of the
 * body. The body scrolled on the vertical axis, and it also scrolled that
 * overflow. The scroll region of a panel (`narabi.fit.scroll`) now clips the
 * horizontal axis.
 *
 * The page has a touch screen, so each hit area takes the 44px floor. Rides the
 * real browser because jsdom loads no stylesheet and lays nothing out.
 */
describe('panel body horizontal scroll (real browser)', () => {
	it('keeps the body of a drawer to its width at a phone width', async () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Edit visit">
					{/* A body as wide as the panel has no room at its sides for the hit area. */}
					<DrawerBody className="mx-0 px-0">
						<Field>
							<Label>Photos</Label>
							<FileUploadInput placeholder="Add photos" />
						</Field>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		await frames()

		const body = getSlot(document.body, 'drawer-body')

		// The hit area goes past the edge, so the content of the body is wider than the body.
		// A reader can scroll that overflow only when the axis is `auto` or `scroll`.
		expect(body.scrollWidth).toBeGreaterThan(body.clientWidth)

		expect(getComputedStyle(body).overflowX).toBe('hidden')
	})
})
