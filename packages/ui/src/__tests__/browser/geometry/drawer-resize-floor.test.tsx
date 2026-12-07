import { describe, expect, it } from 'vitest'
import {
	Drawer,
	DrawerBody,
	DrawerFooter,
	DrawerPanel,
	type DrawerPanelProps,
	DrawerTitle,
} from '../../../components/drawer'
import { drawerFloor } from '../../../components/drawer/drawer-floor'
import { frames, getSlot, renderUI } from '../../helpers'
import { settledRect } from '../helpers/sample'

/** An open drawer with a grip, at a density step. */
function probe(size: DrawerPanelProps['size']) {
	return (
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel handle height="half" size={size} aria-label="Probe" footer={null}>
				<DrawerTitle>Title</DrawerTitle>
				<DrawerBody>
					<div style={{ height: 2000 }} />
				</DrawerBody>
				<DrawerFooter>
					<button type="button">Save</button>
				</DrawerFooter>
			</DrawerPanel>
		</Drawer>
	)
}

/** The share of the screen that the floor of the open drawer covers, as the splitter rounds it. */
function floorShare(): number {
	const panel = getSlot(document.body, 'drawer')

	const height = panel.getBoundingClientRect().height

	const box = panel.offsetParent as HTMLElement

	return Math.round((drawerFloor(panel, height) / box.clientHeight) * 100)
}

/**
 * The grip of an open drawer reports the floor of the props that the drawer has now.
 *
 * A density step makes the chrome taller, so the floor rises. The panel has a
 * fixed height, so its box stays the same, and an observer of the box does not
 * fire. The grip then kept the floor of the last step as its `aria-valuemin`.
 *
 * Rides the real browser because jsdom lays nothing out.
 */
describe('drawer grip floor (real browser)', () => {
	it('follows a density step while the drawer is open', async () => {
		const { rerender } = renderUI(probe('xs'))

		await frames()

		const handle = getSlot(document.body, 'drawer-handle')

		const before = floorShare()

		expect(Number(handle.getAttribute('aria-valuemin'))).toBeCloseTo(before, 0)

		rerender(probe('xl'))

		await settledRect(getSlot(document.body, 'drawer'))

		await frames()

		const after = floorShare()

		expect(after).toBeGreaterThan(before)

		expect(Number(handle.getAttribute('aria-valuemin'))).toBeCloseTo(after, 0)
	})
})
