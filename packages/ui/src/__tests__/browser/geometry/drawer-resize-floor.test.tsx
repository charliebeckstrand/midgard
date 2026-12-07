import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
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

/** A footer that shows one more line after a click, from its own state. */
function GrowingFooter() {
	const [error, setError] = useState(false)

	return (
		<DrawerFooter>
			{error ? <p style={{ height: 120 }}>Could not save.</p> : null}
			<button type="button" onClick={() => setError(true)}>
				Save
			</button>
		</DrawerFooter>
	)
}

/** An open drawer of a fixed height with a grip, at a density step. */
function probe(size: DrawerPanelProps['size']) {
	return (
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel handle height="half" size={size} aria-label="Probe" footer={null}>
				<DrawerTitle>Title</DrawerTitle>
				<DrawerBody>
					<div style={{ height: 2000 }} />
				</DrawerBody>
				<GrowingFooter />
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

/** The floor that the grip reports. */
function reportedFloor(): number {
	return Number(getSlot(document.body, 'drawer-handle').getAttribute('aria-valuemin'))
}

/**
 * The grip of an open drawer reports the floor of the chrome that the drawer has now.
 *
 * Chrome that grows makes the floor rise. The panel has a fixed height, so its
 * box stays the same, and an observer of the box alone does not fire. The grip
 * then kept the old floor as its `aria-valuemin`.
 *
 * Rides the real browser because jsdom lays nothing out.
 */
describe('drawer grip floor (real browser)', () => {
	it('follows a density step while the drawer is open', async () => {
		const { rerender } = renderUI(probe('xs'))

		await frames()

		const before = floorShare()

		expect(reportedFloor()).toBe(before)

		rerender(probe('xl'))

		await settledRect(getSlot(document.body, 'drawer'))

		await frames()

		const after = floorShare()

		expect(after).toBeGreaterThan(before)

		expect(reportedFloor()).toBe(after)
	})

	it('follows chrome that grows from state inside the drawer', async () => {
		renderUI(probe('md'))

		await frames()

		const before = floorShare()

		await userEvent.click(
			getSlot(document.body, 'drawer-footer').querySelector('button') as HTMLElement,
		)

		await frames()

		const after = floorShare()

		expect(after).toBeGreaterThan(before)

		expect(reportedFloor()).toBe(after)
	})
})
