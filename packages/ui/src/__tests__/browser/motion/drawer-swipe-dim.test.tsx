import type { ReactElement, ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Form, FormGuard } from '../../../modules/form'
import { UIProvider } from '../../../providers/ui'
import { attach, fireEvent, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { pull, readDim, sampleDim } from '../helpers/drawer-swipe'
import { makeFinger } from '../helpers/finger'
import { waitForOverlayRest } from '../helpers/motion-frame'

/**
 * A swipe on a `Drawer` lightens the dim behind it with the finger, and the dim
 * then travels with the panel: back to its strength, or to clear.
 *
 * Real Motion is necessary, because the instant mock ends the exit at once.
 */

function SwipePanel({ children }: { children?: ReactNode }) {
	return (
		<DrawerPanel height="half">
			<DrawerTitle>Swipe</DrawerTitle>
			{children}
		</DrawerPanel>
	)
}

/** Opens `ui` over a page, and waits until the page has its whole dim. */
async function openOver(ui: ReactElement) {
	const page = attach(document.createElement('main'))

	const { rerender } = renderUI(ui)

	const panel = getSlot(document, 'drawer')

	await waitForOverlayRest(panel)

	await waitFor(() => expect(readDim(page)).toBe(0.5))

	return { page, panel, height: panel.offsetHeight, rerender }
}

describe('Drawer swipe and the dim of the page', () => {
	it('lightens the page with the finger, and darkens it again as the panel springs back', async () => {
		const { page, panel, height } = await openOver(
			<Drawer defaultOpen>
				<SwipePanel />
			</Drawer>,
		)

		const child = page.appendChild(document.createElement('p'))

		const { lift } = pull(0.4, height)

		expect(readDim(page)).toBeCloseTo(0.3, 2)

		// The blur of 8 px gets smaller with the dim.
		expect(getComputedStyle(page).filter).toMatch(/^blur\(4\.8\d*px\)/)

		// The share stays on the marked element, so a move does not restyle its contents.
		expect(getComputedStyle(child).getPropertyValue('--page-dim-share')).toBe('1')

		lift()

		const dims = await sampleDim(page, () => panel.getAnimations().length === 0)

		expect(dims[0]).toBeLessThan(0.35)

		expect(dims.every((dim, index) => dim >= (dims[index - 1] ?? 0) - 0.001)).toBe(true)

		await expect.poll(() => page.hasAttribute('data-page-dim-held')).toBe(false)

		// The dim is whole at the end of the return, with no fade after it.
		expect(readDim(page)).toBe(0.5)

		expect(page.getAnimations()).toHaveLength(0)

		expect(page.style.cssText).toBe('')
	})

	it('lets the page go when the finger brings the panel back to its rest', async () => {
		const { page, height } = await openOver(
			<Drawer defaultOpen>
				<SwipePanel />
			</Drawer>,
		)

		const { finger } = pull(0.4, height)

		finger('touchmove', 50, 100, 400)

		finger('touchend', 50, 100, 800)

		await expect.poll(() => page.hasAttribute('data-page-dim-held')).toBe(false)

		expect(readDim(page)).toBe(0.5)

		expect(page.style.cssText).toBe('')
	})

	it('clears the page with the panel that a release throws away', async () => {
		const { page, height } = await openOver(
			<Drawer defaultOpen>
				<SwipePanel />
			</Drawer>,
		)

		const { lift } = pull(0.6, height)

		lift()

		const travels = new Set<Animation>()

		const dims = await sampleDim(page, () => {
			for (const travel of page.getAnimations()) travels.add(travel)

			return !page.hasAttribute('data-page-dim')
		})

		// The page clears in the travel of the throw. The close does not start another one.
		expect(travels.size).toBe(1)

		expect(dims[0]).toBeGreaterThan(0.1)

		expect(dims[0]).toBeLessThanOrEqual(0.201)

		// No frame darkens the page again, also when the panel leaves the document.
		expect(dims.every((dim, index) => dim <= (dims[index - 1] ?? 1) + 0.001)).toBe(true)

		expect(dims.at(-1)).toBeCloseTo(0, 2)

		expect(page.getAnimations()).toHaveLength(0)

		expect(page.style.cssText).toBe('')
	})

	it('lightens the scrim of a drawer in a container', async () => {
		const container = attach(document.createElement('div'))

		container.style.cssText = 'position: relative; height: 400px'

		renderUI(
			<Drawer defaultOpen>
				<DrawerPanel height="half" container={container}>
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>,
		)

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		const { lift } = pull(0.4, panel.offsetHeight)

		const scrim = getSlot(document, 'overlay-backdrop')

		const readOpacity = () => Number(getComputedStyle(scrim).opacity)

		expect(readOpacity()).toBeCloseTo(0.6, 2)

		lift()

		expect(scrim.getAnimations()).toHaveLength(1)

		await expect.poll(readOpacity).toBe(1)

		await expect.poll(() => scrim.style.cssText).toBe('')

		// A finger that takes the panel during its return stops the scrim too.
		pull(0.6, panel.offsetHeight).finger('touchcancel', 50, 300, 700)

		for (const animation of [...panel.getAnimations(), ...scrim.getAnimations()]) {
			animation.pause()

			animation.currentTime = 60
		}

		const caught = readOpacity()

		expect(caught).toBeLessThan(0.7)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 300, 800)

		expect(scrim.getAnimations()).toEqual([])

		expect(readOpacity()).toBeCloseTo(caught, 2)

		// The scrim stays clear at the end of a close, until the panel leaves.
		fireEvent.keyDown(panel, { key: 'Escape' })

		await waitFor(() => expect(scrim.getAnimations()).toHaveLength(1))

		expect(scrim.style.opacity).toBe('0')
	})

	it('lightens the overlay under the drawer, and not the page that this overlay dims', async () => {
		const { page, height } = await openOver(
			<>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Lower">Lower</DialogPanel>
				</Dialog>
				<Drawer defaultOpen>
					<SwipePanel />
				</Drawer>
			</>,
		)

		const lower = getSlot(document, 'dialog')

		await waitFor(() => expect(readDim(lower)).toBe(0.5))

		const { lift } = pull(0.6, height)

		expect(readDim(lower)).toBeCloseTo(0.2, 2)

		expect(readDim(page)).toBe(0.5)

		lift()

		const pageDims: number[] = []

		const dims = await sampleDim(lower, () => {
			pageDims.push(readDim(page))

			return !lower.hasAttribute('data-page-dim')
		})

		// The lower overlay clears with the panel, in more than one step and with no
		// step back, and the page keeps its dim.
		expect(dims.every((dim, index) => dim <= (dims[index - 1] ?? 0.2) + 0.001)).toBe(true)

		expect(dims.filter((dim) => dim > 0.01 && dim < 0.19).length).toBeGreaterThan(1)

		expect(new Set(pageDims)).toEqual(new Set([0.5]))
	})

	it.each([
		['closes', true],
		['unmounts', false],
	])('fades the page when the swipe %s the overlay under the drawer too', async (_, stays) => {
		function Both() {
			const [open, setOpen] = useState(true)

			return (
				<>
					{(open || stays) && (
						<Dialog open={open} onOpenChange={setOpen}>
							<DialogPanel aria-label="Lower">Lower</DialogPanel>
						</Dialog>
					)}
					<Drawer open={open} onOpenChange={setOpen}>
						<SwipePanel />
					</Drawer>
				</>
			)
		}

		const { page, height } = await openOver(<Both />)

		const { lift } = pull(0.6, height)

		lift()

		// The dim of an overlay that unmounts fades after its mark goes.
		const dims = await sampleDim(
			page,
			() => !page.hasAttribute('data-page-dim') && page.getAnimations().length === 0,
		)

		expect(dims.filter((dim) => dim > 0.02 && dim < 0.48).length).toBeGreaterThan(1)
	})

	/** Opens a drawer over a page. `open` opens a Dialog over both, and `close` closes the Dialog. */
	async function openUnder() {
		const ui = (open: boolean) => (
			<>
				<Drawer defaultOpen>
					<SwipePanel />
				</Drawer>
				<Dialog open={open} onOpenChange={() => {}}>
					<DialogPanel aria-label="Upper">Upper</DialogPanel>
				</Dialog>
			</>
		)

		const { rerender, ...drawer } = await openOver(ui(false))

		return { ...drawer, open: () => rerender(ui(true)), close: () => rerender(ui(false)) }
	}

	it('gives the page to an overlay that opens as the panel springs back', async () => {
		const { page, height, open } = await openUnder()

		pull(0.4, height).lift()

		const [back] = page.getAnimations()

		open()

		const dims = await sampleDim(page, () => readDim(page) === 0.5)

		// The dim of the Dialog takes the page over from its place, in more than one step.
		expect(page.getAnimations()).not.toContain(back)

		expect(dims[0]).toBeLessThan(0.45)

		expect(dims.every((dim, index) => dim >= (dims[index - 1] ?? 0) - 0.001)).toBe(true)
	})

	it('gives the page to an overlay that opens while the finger holds the panel', async () => {
		const { page, height, open } = await openUnder()

		pull(0.4, height)

		expect(readDim(page)).toBeCloseTo(0.3, 2)

		open()

		// The dim is whole when its travel ends, and the end event then lets the page go.
		await expect.poll(() => page.hasAttribute('data-page-dim-held')).toBe(false)

		expect(readDim(page)).toBe(0.5)
	})

	it('keeps the dim of the page when the overlay over the drawer closes', async () => {
		const { page, open, close } = await openUnder()

		open()

		await waitForOverlayRest(getSlot(document, 'dialog'))

		close()

		const dims = await sampleDim(page, () => screen.queryByText('Upper') === null)

		expect(new Set(dims)).toEqual(new Set([0.5]))
	})

	it('goes back to the whole dim, with no flash, when a form asks before the close', async () => {
		const { page, panel, height } = await openOver(
			<UIProvider>
				<Drawer defaultOpen>
					<SwipePanel>
						<Form defaultValues={{ name: '' }}>
							<FormGuard />
							<DrawerBody>
								<Input name="name" aria-label="Name" />
							</DrawerBody>
						</Form>
					</SwipePanel>
				</Drawer>
			</UIProvider>,
		)

		await userEvent.fill(screen.getByLabelText('Name'), 'Ada')

		const { lift } = pull(0.6, height)

		lift()

		const dims = await sampleDim(
			page,
			() =>
				screen.queryByText('Discard unsaved changes?') !== null &&
				panel.getAnimations().length === 0,
		)

		// The page is at 0.2 at the release. The form holds the close, so no throw clears it.
		expect(Math.min(...dims)).toBeGreaterThan(0.1)

		// The question dims the page in more than one step.
		expect(dims.some((dim) => dim > 0.25 && dim < 0.45)).toBe(true)

		await expect.poll(() => readDim(page)).toBe(0.5)
	})
})
