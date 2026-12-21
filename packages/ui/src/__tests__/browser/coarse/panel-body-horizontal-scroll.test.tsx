import { describe, expect, it } from 'vitest'
import { Drawer, DrawerBody, DrawerPanel } from '../../../components/drawer'
import { Field, Label } from '../../../components/fieldset'
import { FileUploadInput } from '../../../components/file-upload'
import { frames, getSlot, renderUI } from '../../helpers'

/**
 * The body of a panel never scrolls on the horizontal axis.
 *
 * On a phone, the body of the Edit visit drawer of Places scrolled a few pixels
 * to the side. The 44px hit area of the small Browse files button at the end of
 * a full-width field went past the edge of the body, and the vertical scroller
 * of the body also scrolled that overflow. The scroll region of a panel
 * (`narabi.fit.scroll`) now clips the horizontal axis.
 *
 * The page has a touch screen, so each hit area takes the 44px floor. Rides the
 * real browser because jsdom loads no stylesheet and lays nothing out.
 */
describe('panel body horizontal scroll (real browser)', () => {
	it('keeps the body of a drawer to its width at a phone width', async () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Edit visit">
					<DrawerBody>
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
