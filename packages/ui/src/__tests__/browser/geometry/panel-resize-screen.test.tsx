import { beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import { act, getSlot, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A panel that the reader resized, on a screen that changes its size while the
 * panel is open: a phone that turns, or a window that narrows. The panel kept
 * its size in pixels, so its grip went off the screen. Real layout, so real
 * browser.
 */
describe('a resized panel on a screen that changes (real browser)', () => {
	const drawer = () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel handle height="half" aria-label="Filters">
					<DrawerTitle>Filters</DrawerTitle>
					<DrawerBody>Body</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		return getSlot(document.body, 'drawer')
	}

	const press = async (slot: string, keys: string) => {
		act(() => getSlot(document.body, slot).focus())

		await userEvent.keyboard(keys)
	}

	beforeEach(() => page.viewport(414, 896))

	it('keeps a drawer on the screen when the phone turns, and gives its size back after', async () => {
		const panel = drawer()

		await press('drawer-handle', '{ArrowUp}{ArrowUp}{ArrowUp}')

		const { height } = panel.style

		expect(Number.parseFloat(height)).toBeGreaterThan(600)

		await page.viewport(896, 414)

		await waitFor(() => expect(panel.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL))

		await page.viewport(414, 896)

		await waitFor(() => expect(panel.style.height).toBe(height))
	})

	it('squares the corners of a drawer only while it stands at the top of the screen', async () => {
		await page.viewport(414, 600)

		const panel = drawer()

		await press('drawer-handle', '{End}')

		await waitFor(() => expect(panel).toHaveAttribute('data-full'))

		await page.viewport(414, 896)

		await waitFor(() => expect(panel).not.toHaveAttribute('data-full'))
	})

	it.each(['start', 'end'] as const)(
		'keeps the inset of a sheet on the %s edge when the window narrows',
		async (side) => {
			await page.viewport(1200, 800)

			renderUI(
				<Sheet open onOpenChange={() => {}}>
					<SheetPanel handle side={side} aria-label="Details">
						<SheetBody>Body</SheetBody>
					</SheetPanel>
				</Sheet>,
			)

			const panel = getSlot(document.body, 'sheet')

			await press('sheet-handle', '{End}')

			await page.viewport(700, 800)

			await waitFor(() => {
				const box = panel.getBoundingClientRect()

				expect(box.width).toBeLessThan(700)

				expect(box.left).toBeNear(700 - box.right, HALF_PIXEL)

				expect(box.left).toBeGreaterThan(0)
			})
		},
	)
})
