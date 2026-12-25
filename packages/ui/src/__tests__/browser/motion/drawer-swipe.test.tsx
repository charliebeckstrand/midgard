import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Form, FormGuard } from '../../../modules/form'
import { UIProvider } from '../../../providers/ui'
import { getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'

/**
 * A swipe down on a `Drawer` follows the finger, and a release closes the panel
 * or springs it back.
 *
 * Real Motion is necessary: the exit starts from the place and the speed of the
 * release, and the instant mock has neither.
 */

type TouchType = 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel'

/** A finger on `target`. Each step gives its place, and `at` gives the time of the event in ms. */
function makeFinger(target: Element, identifier = 1) {
	return (type: TouchType, x: number, y: number, at = 0) => {
		const touch = new Touch({ identifier, target, clientX: x, clientY: y })

		const lifted = type === 'touchend' || type === 'touchcancel'

		const event = new TouchEvent(type, {
			bubbles: true,
			cancelable: true,
			touches: lifted ? [] : [touch],
			changedTouches: [touch],
		})

		Object.defineProperty(event, 'timeStamp', { value: at })

		target.dispatchEvent(event)

		return event
	}
}

function Probe({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
	const [open, setOpen] = useState(true)

	return (
		<Drawer
			open={open}
			onOpenChange={(next) => {
				onOpenChange?.(next)

				setOpen(next)
			}}
		>
			<DrawerPanel height="half">
				<DrawerTitle>Swipe</DrawerTitle>
				<DrawerBody>
					<button type="button">Tap</button>
					<div data-testid="map" style={{ touchAction: 'none', height: 40 }} />
					<div data-testid="slider" style={{ touchAction: 'pan-y', height: 40 }} />
					<div style={{ height: 2000 }} />
				</DrawerBody>
			</DrawerPanel>
		</Drawer>
	)
}

async function openPanel(ui = <Probe />) {
	renderUI(ui)

	const panel = getSlot(document, 'drawer')

	await waitForOverlayRest(panel)

	return { panel, rest: panel.getBoundingClientRect().top }
}

const readTop = (panel: HTMLElement) => panel.getBoundingClientRect().top

const panelIsGone = () => document.querySelector('[data-slot="drawer"]') === null

describe('Drawer swipe (real browser)', () => {
	it('follows the finger from its rest, with no jump past the slop', async () => {
		const { panel, rest } = await openPanel()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100)

		// The first move down is canceled, so iOS starts no scroll.
		expect(finger('touchmove', 50, 104).defaultPrevented).toBe(true)

		expect(readTop(panel)).toBeCloseTo(rest, 0)

		finger('touchmove', 50, 112)

		expect(readTop(panel)).toBeCloseTo(rest, 0)

		finger('touchmove', 50, 172)

		expect(Math.abs(readTop(panel) - rest - 60)).toBeLessThanOrEqual(HALF_PIXEL)

		// It does not go above its rest.
		finger('touchmove', 50, 60)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)
	})

	it('springs back after a short, slow swipe, with no close', async () => {
		const onOpenChange = vi.fn()

		const { panel, rest } = await openPanel(<Probe onOpenChange={onOpenChange} />)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 162, 200)

		// The finger rests before the lift, so the release has no speed.
		finger('touchend', 50, 162, 600)

		const tops: number[] = []

		await sampleMotionFrames(
			() => {
				tops.push(readTop(panel))

				return panel.getAnimations().length
			},
			(running) => running === 0,
		)

		expect(tops[0]).toBeGreaterThan(rest + 1)

		// No frame turns back toward the finger, and no frame goes above the rest.
		expect(tops.every((top, index) => top <= (tops[index - 1] ?? top) + HALF_PIXEL)).toBe(true)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)

		expect(panel.style.translate).toBe('')

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('closes on a flick, from where the finger let go', async () => {
		const { panel, rest } = await openPanel()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 10)

		finger('touchmove', 50, 132, 26)

		finger('touchmove', 50, 152, 42)

		// iOS reports the lift on the spot of the last move.
		const lift = finger('touchend', 50, 152, 44)

		expect(lift.defaultPrevented).toBe(true)

		const tops: number[] = []

		await sampleMotionFrames(() => {
			if (panel.isConnected) tops.push(readTop(panel))

			return panelIsGone()
		}, Boolean)

		expect(tops[0]).toBeGreaterThanOrEqual(rest + 40 - HALF_PIXEL)

		expect(tops.every((top, index) => top >= (tops[index - 1] ?? top) - HALF_PIXEL)).toBe(true)

		expect(Math.max(...tops)).toBeGreaterThan(window.innerHeight * 0.75)
	})

	it('comes back from where it is when it opens during its exit', async () => {
		function Reopen() {
			const [open, setOpen] = useState(true)

			return (
				<>
					<button type="button" onClick={() => setOpen(true)}>
						Reopen
					</button>
					<Drawer open={open} onOpenChange={setOpen}>
						<DrawerPanel height="half">
							<DrawerTitle>Swipe</DrawerTitle>
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		const { panel, rest } = await openPanel(<Reopen />)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 10)

		finger('touchmove', 50, 152, 30)

		finger('touchend', 50, 152, 31)

		// The exit runs: the overlay is closed, and the panel is on its way off.
		await expect.poll(() => getSlot(document, 'overlay')).toHaveAttribute('data-overlay-closed')

		screen.getByText('Reopen').click()

		await expect
			.poll(() => panel.getAnimations().length + Math.round(readTop(panel) - rest))
			.toBe(0)

		expect(panel.style.translate).toBe('')

		expect(panel).toHaveAttribute('data-open')
	})

	it('leaves from where it is when Escape closes it during the return', async () => {
		const { panel, rest } = await openPanel()

		const height = panel.offsetHeight

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 212, 200)

		finger('touchend', 50, 212, 600)

		await userEvent.keyboard('{Escape}')

		const tops: number[] = []

		await sampleMotionFrames(() => {
			if (panel.isConnected) tops.push(readTop(panel))

			return panelIsGone()
		}, Boolean)

		expect(tops.every((top, index) => top >= (tops[index - 1] ?? top) - HALF_PIXEL)).toBe(true)

		expect(Math.max(...tops)).toBeGreaterThan(rest + height * 0.75)
	})

	it('takes a panel that springs back from where it is', async () => {
		const { panel, rest } = await openPanel()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 212, 200)

		finger('touchend', 50, 212, 600)

		for (const animation of panel.getAnimations()) {
			animation.pause()

			animation.currentTime = 60
		}

		const caught = readTop(panel)

		expect(caught).toBeGreaterThan(rest + 10)

		finger('touchstart', 50, 300, 700)

		expect(Math.abs(readTop(panel) - caught)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchmove', 50, 305, 710)

		expect(Math.abs(readTop(panel) - caught - 5)).toBeLessThanOrEqual(HALF_PIXEL)
	})

	it('leaves a swipe to a scrolled body, a map, and a sideways drag', async () => {
		const { panel, rest } = await openPanel()

		const drag = (target: Element, dx: number, dy: number) => {
			const finger = makeFinger(target)

			finger('touchstart', 50, 100)

			finger('touchmove', 50 + dx, 100 + dy)

			const move = finger('touchmove', 50 + dx * 2, 100 + dy * 2)

			const moved = readTop(panel) - rest

			finger('touchcancel', 50, 100)

			return { moved, prevented: move.defaultPrevented }
		}

		const still = { moved: 0, prevented: false }

		expect(drag(screen.getByTestId('map'), 0, 30)).toEqual(still)

		expect(drag(screen.getByTestId('slider'), 30, 4)).toEqual(still)

		expect(drag(screen.getByText('Tap'), 0, -30)).toEqual(still)

		// A vertical swipe that starts on a slider still moves the panel.
		expect(drag(screen.getByTestId('slider'), 0, 30).moved).toBeGreaterThan(20)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		getSlot(document, 'drawer-body').scrollTop = 200

		expect(drag(screen.getByText('Tap'), 0, 30)).toEqual(still)
	})

	it('springs back while a form with unsaved work asks', async () => {
		const { panel, rest } = await openPanel(
			<UIProvider>
				<Drawer defaultOpen>
					<DrawerPanel>
						<DrawerTitle>Swipe</DrawerTitle>
						<Form defaultValues={{ name: '' }}>
							<FormGuard />
							<DrawerBody>
								<Input name="name" aria-label="Name" />
							</DrawerBody>
						</Form>
					</DrawerPanel>
				</Drawer>
			</UIProvider>,
		)

		await userEvent.fill(screen.getByLabelText('Name'), 'Ada')

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 10)

		finger('touchmove', 50, 212, 60)

		finger('touchend', 50, 212, 61)

		expect(await screen.findByText('Discard unsaved changes?')).toBeVisible()

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)
	})
})
