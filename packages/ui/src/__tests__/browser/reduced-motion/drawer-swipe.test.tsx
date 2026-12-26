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
