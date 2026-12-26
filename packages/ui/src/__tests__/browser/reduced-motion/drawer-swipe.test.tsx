import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Drawer, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { attach, getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { makeFinger } from '../helpers/finger'
import { sampleMotionFrames } from '../helpers/motion-frame'

/**
 * Under reduced motion, a `Drawer` still follows the finger, because the reader
 * moves it. The travels after the release land at once.
 */

function Page({ open: initial }: { open: boolean }) {
	const [open, setOpen] = useState(initial)

	const [last, setLast] = useState(initial)

	if (initial !== last) {
		setLast(initial)

		setOpen(initial)
	}

	return (
		<Drawer open={open} onOpenChange={setOpen}>
			<DrawerPanel height="half">
				<DrawerTitle>Swipe</DrawerTitle>
			</DrawerPanel>
		</Drawer>
	)
}

describe('Drawer swipe under reduced motion', () => {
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

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		const rest = readTop()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 162, 200)

		expect(Math.abs(readTop() - rest - 50)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchend', 50, 162, 600)

		expect(panel.getAnimations()).toEqual([])

		expect(Math.abs(readTop() - rest)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchstart', 50, 100, 700)

		finger('touchmove', 50, 112, 710)

		finger('touchmove', 50, 212, 740)

		finger('touchend', 50, 212, 741)

		// The throw of the swipe does not run. Only the tween of the exit can.
		expect(
			panel
				.getAnimations()
				.filter((animation) => animation.effect instanceof KeyframeEffect)
				.flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes())
				.filter((frame) => 'translate' in frame),
		).toEqual([])

		await expect.poll(() => document.querySelector('[data-slot="drawer"]')).toBeNull()
	})

	/** Opens a drawer over a page, and pulls the panel down by `share` of its height. */
	async function pullOver(share: number) {
		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(<Page open />)

		const panel = getSlot(document, 'drawer')

		const readDim = () => {
			const [, brightness] = /brightness\(([\d.]+)\)/.exec(getComputedStyle(page).filter) ?? []

			return 1 - Number(brightness ?? 1)
		}

		await expect.poll(readDim).toBe(0.5)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		const finger = makeFinger(screen.getByText('Swipe'))

		const end = 112 + panel.offsetHeight * share

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, end, 200)

		const held = readDim()

		finger('touchend', 50, end, 600)

		/** The dim of each frame until the page has no mark. */
		const sample = async () => {
			const dims: number[] = []

			await sampleMotionFrames(
				() => {
					dims.push(readDim())

					return page.hasAttribute('data-page-dim')
				},
				(marked) => !marked,
			)

			return dims
		}

		return { page, held, sample, close: () => rerender(<Page open={false} />) }
	}

	it('fades the dim of the page to clear after a release that closes', async () => {
		const { held, sample } = await pullOver(0.6)

		expect(held).toBeCloseTo(0.2, 2)

		const dims = await sample()

		expect(dims.every((dim) => dim <= held + 0.001)).toBe(true)

		// The page is on its way to clear before the panel leaves the document.
		expect(dims.some((dim) => dim > 0.001 && dim < held - 0.01)).toBe(true)
	})

	it('clears the page when a close comes during the return of the dim', async () => {
		const { held, sample, close } = await pullOver(0.4)

		close()

		const dims = await sample()

		expect(Math.max(...dims)).toBeLessThanOrEqual(held + 0.05)
	})

	it('clears the page from its place when a close comes late in the return of the dim', async () => {
		const { page, sample, close } = await pullOver(0.4)

		const [fade] = page.getAnimations()

		if (!fade) throw new Error('no return of the dim')

		// At 120 of 150 ms, the dim is at 0.46 on its way from 0.3 to 0.5.
		fade.pause()

		fade.currentTime = 120

		close()

		const dims = await sample()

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

		const readShare = () => Number(getComputedStyle(scrim).getPropertyValue('--page-dim-share'))

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		const finger = makeFinger(screen.getByText('Swipe'))

		const pull = (share: number, time: number) => {
			finger('touchstart', 50, 100, time)

			finger('touchmove', 50, 112, time + 100)

			finger('touchmove', 50, 112 + panel.offsetHeight * share, time + 200)

			expect(readShare()).toBeCloseTo(1 - share, 2)

			finger('touchend', 50, 112 + panel.offsetHeight * share, time + 600)
		}

		pull(0.4, 0)

		expect(readShare()).toBeLessThan(0.9)

		await expect.poll(readShare).toBe(1)

		await expect.poll(() => scrim.style.cssText).not.toContain('--page-dim-share')

		pull(0.6, 1000)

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
