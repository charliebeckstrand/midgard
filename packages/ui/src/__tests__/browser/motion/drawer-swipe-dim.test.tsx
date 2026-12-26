import type { ReactElement, ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Form, FormGuard } from '../../../modules/form'
import { UIProvider } from '../../../providers/ui'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { makeFinger } from '../helpers/finger'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'

/**
 * A swipe on a `Drawer` lightens the dim behind it with the finger, and the dim
 * then travels with the panel: back to its strength, or to clear.
 *
 * Real Motion is necessary, because the instant mock ends the exit at once.
 */

/** The dim that `element` paints: 0 for the page as it is, and 0.5 for a flat dim. */
function readDim(element: Element) {
	const [, brightness] = /brightness\(([\d.]+)\)/.exec(getComputedStyle(element).filter) ?? []

	return 1 - Number(brightness ?? 1)
}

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

	renderUI(ui)

	const panel = getSlot(document, 'drawer')

	await waitForOverlayRest(panel)

	await waitFor(() => expect(readDim(page)).toBe(0.5))

	return { page, panel, height: panel.offsetHeight }
}

/** Pulls the panel down by `share` of `height`, and holds it there. */
function pull(share: number, height: number) {
	const finger = makeFinger(screen.getByText('Swipe'))

	const end = 112 + height * share

	finger('touchstart', 50, 100, 0)

	finger('touchmove', 50, 112, 100)

	finger('touchmove', 50, end, 200)

	return { finger, end }
}

/** The dim of `page` in each frame until `ended`. */
async function sampleDim(page: Element, ended: () => boolean) {
	const dims: number[] = []

	await sampleMotionFrames(
		() => {
			dims.push(readDim(page))

			return ended()
		},
		(done) => done,
	)

	return dims
}

describe('Drawer swipe and the dim of the page', () => {
	it('lightens the page with the finger, and darkens it again as the panel springs back', async () => {
		const { page, panel, height } = await openOver(
			<Drawer defaultOpen>
				<SwipePanel />
			</Drawer>,
		)

		const child = page.appendChild(document.createElement('p'))

		const { finger, end } = pull(0.4, height)

		expect(readDim(page)).toBeCloseTo(0.3, 2)

		// The blur of 8 px gets smaller with the dim.
		expect(getComputedStyle(page).filter).toMatch(/^blur\(4\.8\d*px\)/)

		// The share stays on the marked element, so a move does not restyle its contents.
		expect(getComputedStyle(child).getPropertyValue('--page-dim-share')).toBe('1')

		finger('touchend', 50, end, 600)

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

		const { finger, end } = pull(0.6, height)

		finger('touchend', 50, end, 600)

		let fades = 0

		const dims = await sampleDim(page, () => {
			fades += page.getAnimations().filter((move) => move instanceof CSSTransition).length

			return !page.hasAttribute('data-page-dim')
		})

		// The page clears in the time of the panel. The close does not start a fade.
		expect(fades).toBe(0)

		expect(dims[0]).toBeGreaterThan(0.1)

		expect(dims[0]).toBeLessThanOrEqual(0.2)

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

		const { finger, end } = pull(0.4, panel.offsetHeight)

		const scrim = getSlot(document, 'overlay-backdrop')

		const readBlur = () => {
			const [, blur] = /blur\(([\d.]+)px\)/.exec(getComputedStyle(scrim).backdropFilter) ?? []

			return Number(blur)
		}

		// The whole blur is 8 px.
		expect(readBlur()).toBeCloseTo(4.8, 1)

		finger('touchend', 50, end, 600)

		expect(scrim.getAnimations()).toHaveLength(1)

		await expect.poll(readBlur).toBe(8)

		await expect.poll(() => scrim.style.getPropertyValue('--page-dim-share')).toBe('')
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

		const lower = screen.getByText('Lower').closest('[data-slot="overlay"]')

		if (!lower) throw new Error('no lower overlay')

		await waitFor(() => expect(readDim(lower)).toBe(0.5))

		const { finger, end } = pull(0.6, height)

		expect(readDim(lower)).toBeCloseTo(0.2, 2)

		expect(readDim(page)).toBe(0.5)

		finger('touchend', 50, end, 600)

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

		const { finger, end } = pull(0.6, height)

		finger('touchend', 50, end, 600)

		const dims = await sampleDim(page, () => !page.hasAttribute('data-page-dim'))

		expect(dims.filter((dim) => dim > 0.02 && dim < 0.48).length).toBeGreaterThan(1)
	})

	it('gives the page to an overlay that opens as the panel springs back', async () => {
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

		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(ui(false))

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		await waitFor(() => expect(readDim(page)).toBe(0.5))

		const { finger, end } = pull(0.4, panel.offsetHeight)

		finger('touchend', 50, end, 600)

		const travels = () =>
			page.getAnimations().filter((animation) => !(animation instanceof CSSTransition))

		expect(travels()).toHaveLength(1)

		rerender(ui(true))

		// The travel would hide the dim of the Dialog until its end. The fade takes over.
		expect(travels()).toHaveLength(0)

		expect(readDim(page)).toBeLessThan(0.5)

		await expect.poll(() => readDim(page)).toBe(0.5)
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

		const { finger, end } = pull(0.6, height)

		finger('touchend', 50, end, 600)

		const dims = await sampleDim(
			page,
			() =>
				screen.queryByText('Discard unsaved changes?') !== null &&
				panel.getAnimations().length === 0,
		)

		// The page is at 0.2 at the release. The throw runs for the frames before the question.
		expect(Math.min(...dims)).toBeGreaterThan(0.1)

		// The question dims the page in more than one step.
		expect(dims.some((dim) => dim > 0.25 && dim < 0.45)).toBe(true)

		await expect.poll(() => readDim(page)).toBe(0.5)
	})
})
