import type { ReactElement } from 'react'
import { startTransition } from 'react'
import { describe, expect, it, onTestFinished } from 'vitest'
import { Drawer, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { attach, deferred, fireEvent, getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { pull, readDim, sampleDim } from '../helpers/drawer-swipe'
import { makeFinger } from '../helpers/finger'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'
import { SlowOwner } from '../helpers/slow-owner'

/**
 * Under reduced motion, a `Drawer` still follows the finger, because the reader
 * moves it. After the release, the panel does not slide: it fades out where it is,
 * or it is at its rest at once and fades in there. The dim behind it fades with it.
 */

/** The keyframes of `panel` that move it. */
const slides = (panel: Element) =>
	panel
		.getAnimations()
		.flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes())
		.filter((frame) => 'translate' in frame || 'transform' in frame)

/** How many times `dims` goes from a rise to a fall, or from a fall to a rise. */
function countTurns(dims: readonly number[]) {
	const steps = dims
		.map((dim, index) => dim - (dims[index - 1] ?? dim))
		.filter((step) => Math.abs(step) > 0.001)

	return steps.filter((step, index) => step * (steps[index - 1] ?? step) < 0).length
}

describe('Drawer swipe under reduced motion', () => {
	it('dims the page from the start even when the drawer defers the dim for a slide', async () => {
		const page = attach(document.createElement('main'))

		renderUI(
			<Drawer defaultOpen>
				<DrawerPanel height="half" deferPageDim>
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'flat')

		await waitForOverlayRest(getSlot(document, 'drawer'))
	})

	it('follows the finger, and lands at once after the release', async () => {
		renderUI(
			<Drawer defaultOpen>
				<DrawerPanel height="half">
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>,
		)

		const panel = getSlot(document, 'drawer')

		const readTop = () => panel.getBoundingClientRect().top

		await waitForOverlayRest(panel)

		const rest = readTop()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 162, 200)

		expect(Math.abs(readTop() - rest - 50)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchend', 50, 162, 600)

		expect(slides(panel)).toEqual([])

		expect(Math.abs(readTop() - rest)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchstart', 50, 100, 700)

		finger('touchmove', 50, 112, 710)

		finger('touchmove', 50, 212, 740)

		finger('touchend', 50, 212, 741)

		expect(slides(panel)).toEqual([])

		await expect.poll(() => document.querySelector('[data-slot="drawer"]')).toBeNull()
	})

	/** Opens a drawer over a page, and pulls the panel down by `share` of its height. */
	async function pullOver(
		share: number,
		ui: ReactElement = (
			<Drawer defaultOpen>
				<DrawerPanel height="half">
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>
		),
	) {
		const page = attach(document.createElement('main'))

		renderUI(ui)

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		const { lift } = pull(share, panel.offsetHeight)

		const held = readDim(page)

		lift()

		return { page, held, close: () => fireEvent.keyDown(panel, { key: 'Escape' }) }
	}

	it('fades the dim of the page to clear after a release that closes', async () => {
		const { page, held } = await pullOver(0.6)

		expect(held).toBeCloseTo(0.2, 2)

		const dims = await sampleDim(page)

		expect(dims.every((dim) => dim <= held + 0.001)).toBe(true)

		// The page is on its way to clear before the panel leaves the document.
		expect(dims.some((dim) => dim > 0.001 && dim < held - 0.01)).toBe(true)
	})

	it('fades the dim one time when the owner answers in a transition', async () => {
		const { page } = await pullOver(0.6, <SlowOwner />)

		const dims = await sampleDim(page)

		expect(countTurns(dims)).toBe(0)
	})

	it('fades the dim one time while another transition of the page waits', async () => {
		const work = deferred()

		onTestFinished(() => work.resolve())

		startTransition(() => work.promise)

		const { page, held } = await pullOver(0.6)

		// The other transition ends in the middle of the fade.
		const dims = await sampleDim(page, () => {
			if (readDim(page) < held - 0.05) work.resolve()

			return !page.hasAttribute('data-page-dim')
		})

		expect(countTurns(dims)).toBe(0)
	})

	it('turns the dim one time when the owner refuses in a transition', async () => {
		const { page } = await pullOver(0.6, <SlowOwner refuses />)

		const panel = getSlot(document, 'drawer')

		// The return ends at the whole dim.
		const dims = await sampleDim(page, () => panel.dataset.asks === '1' && readDim(page) === 0.5)

		expect(countTurns(dims)).toBe(1)
	})

	it('turns the dim one time when a close comes during its return', async () => {
		const { page, close } = await pullOver(0.4)

		close()

		const dims = await sampleDim(page)

		// The return goes on until the browser has painted the close.
		expect(countTurns(dims)).toBeLessThanOrEqual(1)

		expect(dims.at(-1)).toBe(0)
	})

	it('clears the page from its place when a close comes late in the return of the dim', async () => {
		const { page, close } = await pullOver(0.4)

		const fades = [getSlot(document, 'drawer'), page].flatMap((element) => element.getAnimations())

		expect(fades).toHaveLength(2)

		// The fade waits for 33 ms. At 90 of its 150 ms, the dim is at 0.46 on its way from 0.3 to 0.5.
		for (const fade of fades) {
			fade.pause()

			fade.currentTime = 33 + 90
		}

		close()

		const dims = await sampleDim(page)

		expect(dims[0]).toBeGreaterThan(0.32)

		expect(Math.max(...dims)).toBeLessThan(0.47)
	})

	// A fade is not a motion, so the dim fades from the place of the release.
	it('fades the dim after the release, also of a scrim', async () => {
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

		const scrim = getSlot(document, 'overlay-backdrop')

		const readShare = () => Number(getComputedStyle(scrim).opacity)

		await waitForOverlayRest(panel)

		const swipe = (share: number, at: number) => {
			const { lift } = pull(share, panel.offsetHeight, at)

			expect(readShare()).toBeCloseTo(1 - share, 2)

			lift()
		}

		swipe(0.4, 0)

		expect(readShare()).toBeLessThan(0.9)

		await expect.poll(readShare).toBe(1)

		swipe(0.6, 1000)

		expect(readShare()).toBeLessThan(0.41)

		const shares: number[] = []

		await sampleMotionFrames(
			() => {
				if (scrim.isConnected) shares.push(readShare())

				return scrim.isConnected
			},
			(connected) => !connected,
		)

		expect(shares.every((share) => share < 0.41)).toBe(true)
	})
})
