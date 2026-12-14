import type { ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { DrawerPanelProps } from '../../../components/drawer'
import {
	Drawer,
	DrawerBody,
	DrawerFooter,
	DrawerPanel,
	DrawerTitle,
} from '../../../components/drawer'
import { drawerFloor } from '../../../components/drawer/drawer-floor'
import { Sheet, SheetBody, SheetFooter, SheetPanel, SheetTitle } from '../../../components/sheet'
import { sheetFloor } from '../../../components/sheet/sheet-floor'
import { frames, getSlot, renderUI } from '../../helpers'
import { settledRect } from '../helpers/sample'

/** Chrome that shows one more line after a click on Save, from its own state. */
function GrowingLine({ children }: { children: (line: ReactNode) => ReactNode }) {
	const [error, setError] = useState(false)

	return children(
		<>
			{error ? <p style={{ height: 120 }}>Could not save.</p> : null}
			<button type="button" onClick={() => setError(true)}>
				Save
			</button>
		</>,
	)
}

/** An open drawer of a fixed height with a grip, at a density step. */
function drawer(size: DrawerPanelProps['size']) {
	return (
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel handle height="half" size={size} aria-label="Probe" footer={false}>
				<DrawerTitle>Title</DrawerTitle>
				<DrawerBody>
					<div style={{ height: 2000 }} />
				</DrawerBody>
				<GrowingLine>{(line) => <DrawerFooter>{line}</DrawerFooter>}</GrowingLine>
			</DrawerPanel>
		</Drawer>
	)
}

/**
 * The share of the screen that the floor of the open panel covers, as the
 * splitter rounds it.
 */
function floorShare(slot: 'drawer' | 'sheet'): number {
	const panel = getSlot(document.body, slot)

	const height = panel.getBoundingClientRect().height

	const box = panel.offsetParent as HTMLElement

	const floor = slot === 'drawer' ? drawerFloor(panel, height) : sheetFloor(panel, height, 'height')

	return Math.round((floor / box.clientHeight) * 100)
}

/** The floor that the grip of the open panel reports. */
function reportedFloor(slot: 'drawer' | 'sheet'): number {
	return Number(getSlot(document.body, `${slot}-handle`).getAttribute('aria-valuemin'))
}

/**
 * The grip of an open panel reports the floor of the chrome that the panel has now.
 *
 * The floor is the panel less its body. Chrome that grows makes the floor rise
 * and the body shrink. A panel of a fixed height keeps its box, so an observer
 * of the box alone does not fire. The grip then kept the old floor as its
 * `aria-valuemin`.
 *
 * Rides the real browser because jsdom lays nothing out.
 */
describe('panel grip floor (real browser)', () => {
	it('follows a density step on an open drawer', async () => {
		const { rerender } = renderUI(drawer('xs'))

		await frames()

		const before = floorShare('drawer')

		expect(reportedFloor('drawer')).toBe(before)

		rerender(drawer('xl'))

		await settledRect(getSlot(document.body, 'drawer'))

		await frames()

		const after = floorShare('drawer')

		expect(after).toBeGreaterThan(before)

		expect(reportedFloor('drawer')).toBe(after)
	})

	it('follows chrome that grows from state inside a drawer', async () => {
		renderUI(drawer('md'))

		await frames()

		const before = floorShare('drawer')

		await page.getByRole('button', { name: 'Save' }).click()

		await frames()

		const after = floorShare('drawer')

		expect(after).toBeGreaterThan(before)

		expect(reportedFloor('drawer')).toBe(after)
	})

	it('follows chrome that grows from state inside a bottom sheet that a key sized', async () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel handle side="bottom" aria-label="Probe" footer={false}>
					<SheetTitle>Title</SheetTitle>
					<SheetBody>
						<div style={{ height: 2000 }} />
					</SheetBody>
					<GrowingLine>{(line) => <SheetFooter>{line}</SheetFooter>}</GrowingLine>
				</SheetPanel>
			</Sheet>,
		)

		await frames()

		// A key step commits a size, so the box of the sheet stays the same from here.
		getSlot(document.body, 'sheet-handle').focus()

		await userEvent.keyboard('{ArrowUp}')

		await frames()

		const before = floorShare('sheet')

		await page.getByRole('button', { name: 'Save' }).click()

		await frames()

		const after = floorShare('sheet')

		expect(after).toBeGreaterThan(before)

		expect(reportedFloor('sheet')).toBe(after)
	})
})
