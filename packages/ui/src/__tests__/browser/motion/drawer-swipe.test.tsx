import { startTransition, useLayoutEffect, useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ContextMenu } from '../../../components/context-menu'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Sheet, SheetPanel, SheetTitle } from '../../../components/sheet'
import { Form, FormGuard } from '../../../modules/form'
import { UIProvider } from '../../../providers/ui'
import { deferred, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { frames } from '../../helpers/frames'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { makeFinger } from '../helpers/finger'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'
import { SlowOwner } from '../helpers/slow-owner'

/**
 * A swipe down on a `Drawer` follows the finger, and a release closes the panel
 * or springs it back.
 *
 * Real Motion is necessary: the exit starts from the place and the speed of the
 * release, and the instant mock has neither.
 */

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

async function openPanel(ui = <Probe />, slot = 'drawer') {
	renderUI(ui)

	const panel = getSlot(document, slot)

	await waitForOverlayRest(panel)

	return { panel, rest: panel.getBoundingClientRect().top }
}

/** An owner that answers in a transition, and closes the panel from a layout effect of that commit. */
function SettlingOwner() {
	const [asked, setAsked] = useState(false)

	const [open, setOpen] = useState(true)

	useLayoutEffect(() => {
		if (asked) setOpen(false)
	}, [asked])

	return (
		<Drawer open={open} onOpenChange={() => startTransition(() => setAsked(true))}>
			<DrawerPanel height="half">
				<DrawerTitle>Swipe</DrawerTitle>
			</DrawerPanel>
		</Drawer>
	)
}

/** Pulls the panel down by 40 px, and lets it go in a flick that closes it. */
function flick() {
	const finger = makeFinger(screen.getByText('Swipe'))

	finger('touchstart', 50, 100, 0)

	finger('touchmove', 50, 112, 10)

	finger('touchmove', 50, 132, 26)

	finger('touchmove', 50, 152, 42)

	finger('touchend', 50, 152, 44)
}

/** The places of the running slide of `panel`, in px below its rest, one for each keyframe. */
function readSlide(panel: HTMLElement) {
	const keyframes = panel
		.getAnimations()
		.flatMap(({ effect }) => (effect as KeyframeEffect).getKeyframes())

	return keyframes.map(({ translate }) => {
		const [, share] = /(-?[\d.]+)%/.exec(String(translate)) ?? []

		return (Number(share) / 100) * panel.offsetHeight
	})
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

	it('stays open when a fast finger lifts back at the rest', async () => {
		const onOpenChange = vi.fn()

		const { panel, rest } = await openPanel(<Probe onOpenChange={onOpenChange} />)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 10)

		finger('touchmove', 50, 162, 20)

		// The lift is the first event that tells of the way back.
		finger('touchend', 50, 100, 30)

		await waitForOverlayRest(panel)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)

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

	it.each([
		['answers in a transition', <SlowOwner key="slow" />],
		['closes from a layout effect of its answer', <SettlingOwner key="settling" />],
	])('closes in one travel when the owner %s', async (_, ui) => {
		const { panel } = await openPanel(ui)

		flick()

		const thrown = panel.getAnimations()

		expect(thrown).toHaveLength(1)

		const travels = new Set<Animation>()

		const tops: number[] = []

		await sampleMotionFrames(() => {
			for (const animation of panel.getAnimations()) {
				const { effect } = animation

				const moves =
					effect instanceof KeyframeEffect &&
					effect.getKeyframes().some((frame) => 'translate' in frame)

				if (moves) travels.add(animation)
			}

			if (panel.isConnected) tops.push(readTop(panel))

			return panelIsGone()
		}, Boolean)

		expect([...travels]).toEqual(thrown)

		expect(tops.every((top, index) => top >= (tops[index - 1] ?? top) - HALF_PIXEL)).toBe(true)
	})

	it('asks for the close when the panel is gone, and then leaves at once', async () => {
		const asks: { top: number; moving: number; painted: boolean }[] = []

		let painted = false

		const { panel } = await openPanel(
			<Probe
				onOpenChange={() =>
					asks.push({ top: readTop(panel), moving: panel.getAnimations().length, painted })
				}
			/>,
		)

		flick()

		const [thrown] = panel.getAnimations()

		// The last frame of the throw paints after this callback.
		thrown?.addEventListener('finish', () => {
			requestAnimationFrame(() => {
				painted = true
			})
		})

		await frames(3)

		expect(asks).toEqual([])

		// Each animation of the panel until it leaves: the throw, and no second exit.
		const travels = new Set<Animation>()

		await sampleMotionFrames(() => {
			for (const animation of panel.getAnimations()) travels.add(animation)

			return panelIsGone()
		}, Boolean)

		expect([...travels]).toEqual([thrown])

		expect(asks).toEqual([{ top: expect.any(Number), moving: 0, painted: true }])

		expect(asks[0]?.top).toBeGreaterThanOrEqual(window.innerHeight)
	})

	it('closes after the throw, and reopens, while another transition of the page waits', async () => {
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

		const { rest } = await openPanel(<Reopen />)

		const work = deferred()

		onTestFinished(() => work.resolve())

		startTransition(() => work.promise)

		flick()

		await expect.poll(panelIsGone).toBe(true)

		screen.getByText('Reopen').click()

		await expect.poll(panelIsGone).toBe(false)

		const panel = getSlot(document, 'drawer')

		await expect.poll(() => Math.round(readTop(panel) - rest)).toBe(0)

		await waitForOverlayRest(panel)

		// The panel takes a swipe again.
		flick()

		await expect.poll(panelIsGone).toBe(true)
	})

	it('waits for an owner that refuses in a transition, and then springs back', async () => {
		const { panel, rest } = await openPanel(<SlowOwner refuses />)

		flick()

		const [thrown] = panel.getAnimations()

		// The owner gets the ask at the end of the throw.
		await thrown?.finished

		await frames(3)

		// A finger that lands before the answer does not take the panel.
		makeFinger(screen.getByText('Swipe'))('touchstart', 50, 300, 700)

		expect(readTop(panel)).toBeGreaterThanOrEqual(window.innerHeight)

		await expect.poll(() => panel).toHaveAttribute('data-asks', '1')

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)

		expect(panel.style.translate).toBe('')

		// The panel takes a swipe again.
		flick()

		await expect.poll(() => panel).toHaveAttribute('data-asks', '2')
	})

	it('stays at its rest when the finger drifts after its hold opened a context menu', async () => {
		const { panel, rest } = await openPanel(
			<Drawer defaultOpen>
				<DrawerPanel height="half">
					<DrawerTitle>Swipe</DrawerTitle>
					<DrawerBody>
						<ContextMenu aria-label="Row" items={[{ key: 'rename', label: 'Rename' }]}>
							<div>Row</div>
						</ContextMenu>
						<p>Text</p>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		/** Holds a finger on `target` until the page asks for a menu, and then drags it down. */
		const drift = (target: Element) => {
			const finger = makeFinger(target)

			finger('touchstart', 50, 500)

			target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))

			finger('touchmove', 50, 512)

			finger('touchmove', 50, 562)

			const moved = Math.round(readTop(panel) - rest)

			finger('touchcancel', 50, 562)

			return moved
		}

		// No part takes this event, so the finger still swipes.
		expect(drift(screen.getByText('Text'))).toBe(50)

		await waitForOverlayRest(panel)

		expect(drift(screen.getByText('Row'))).toBe(0)

		expect(await screen.findByRole('menu')).toBeInTheDocument()
	})

	it('leaves the grip to the resize, also while the panel springs back', async () => {
		const { panel } = await openPanel(
			<Drawer defaultOpen>
				<DrawerPanel height="half" handle>
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>,
		)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 212, 200)

		finger('touchend', 50, 212, 600)

		expect(panel.getAnimations().length).toBeGreaterThan(0)

		makeFinger(getSlot(document, 'drawer-handle'))('touchstart', 50, 300, 610)

		expect(panel).not.toHaveAttribute('data-swiping')

		expect(panel.getAnimations().length).toBeGreaterThan(0)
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

		await userEvent.keyboard('{Escape}')

		// The exit runs: the overlay is closed, and the panel is on its way off.
		await expect.poll(() => getSlot(document, 'overlay')).toHaveAttribute('data-overlay-closed')

		screen.getByText('Reopen').click()

		const tops: number[] = []

		await sampleMotionFrames(
			() => {
				tops.push(readTop(panel))

				return panel.getAnimations().length
			},
			(tweens) => tweens === 0,
		)

		// The exit goes on until the return starts. The return starts at no speed, so the
		// panel turns one time.
		const back = tops.slice(tops.indexOf(Math.max(...tops)))

		expect(back.every((top, index) => top <= (back[index - 1] ?? top) + HALF_PIXEL)).toBe(true)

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

		// One travel moves the panel: the slide of the preset does not add to the throw.
		expect(Math.max(...tops)).toBeLessThanOrEqual(rest + height + 1 + HALF_PIXEL)
	})

	it('keeps the swipe when the element under the finger leaves the page', async () => {
		const { panel, rest } = await openPanel()

		const target = document.createElement('p')

		getSlot(document, 'drawer-body').prepend(target)

		const finger = makeFinger(target)

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		target.remove()

		finger('touchmove', 50, 162, 200)

		expect(Math.abs(readTop(panel) - rest - 50)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchend', 50, 162, 600)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(panel.style.translate).toBe('')

		expect(panel).not.toHaveAttribute('data-swiping')
	})

	it.each(['touchend', 'touchcancel'] as const)(
		'leaves the panel to its exit when Escape closes it under the finger, on %s',
		async (lift) => {
			const { panel } = await openPanel()

			const finger = makeFinger(screen.getByText('Swipe'))

			finger('touchstart', 50, 100, 0)

			finger('touchmove', 50, 112, 100)

			finger('touchmove', 50, 162, 200)

			await userEvent.keyboard('{Escape}')

			const thrown = panel.getAnimations()

			const offset = panel.style.translate

			finger(lift, 50, 162, 600)

			// The lift gives the panel back to nothing: the same travel runs, to the same end.
			expect(panel.getAnimations()).toEqual(thrown)

			expect(panel.style.translate).toBe(offset)

			expect(offset).not.toBe('')

			expect(panel).not.toHaveAttribute('data-swiping')

			await expect.poll(panelIsGone).toBe(true)
		},
	)

	it('leaves a swipe to the focused field, to selected text, and to a pinch', async () => {
		const { panel, rest } = await openPanel(
			<Drawer defaultOpen>
				<DrawerPanel>
					<DrawerTitle>Swipe</DrawerTitle>
					<DrawerBody>
						<Input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		const title = screen.getByText('Swipe')

		const swipe = (target: Element, pinch = false) => {
			const finger = makeFinger(target)

			finger('touchstart', 50, 100)

			if (pinch) makeFinger(target, 2)('touchstart', 90, 100)

			finger('touchmove', 50, 112)

			finger('touchmove', 50, 142)

			const moved = Math.round(readTop(panel) - rest)

			finger('touchcancel', 50, 142)

			return moved
		}

		const field = screen.getByLabelText('Name')

		await userEvent.click(field)

		expect(swipe(field)).toBe(0)

		expect(swipe(title, true)).toBe(0)

		getSelection()?.selectAllChildren(title)

		expect(swipe(title)).toBe(0)

		getSelection()?.removeAllRanges()

		expect(swipe(title)).toBe(30)
	})

	it('lets a tap and a scroll through while the panel springs back', async () => {
		const { panel, rest } = await openPanel()

		const tap = screen.getByText('Tap')

		/** Pulls the panel by 50 px, lets go, and stops the return at `time`. */
		const pull = (time: number) => {
			const finger = makeFinger(screen.getByText('Swipe'))

			finger('touchstart', 50, 100, 0)

			finger('touchmove', 50, 112, 100)

			finger('touchmove', 50, 162, 200)

			finger('touchend', 50, 162, 600)

			for (const animation of panel.getAnimations()) {
				animation.pause()

				animation.currentTime = time
			}
		}

		pull(60)

		const first = makeFinger(tap)

		first('touchstart', 50, 300, 700)

		// The browser clicks the control only when the page does not cancel the lift.
		expect(first('touchend', 50, 301, 750).defaultPrevented).toBe(false)

		expect(panel.getAnimations().length).toBeGreaterThan(0)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		// Near the rest, a swipe up takes the panel home, and then scrolls the body.
		pull(300)

		expect(readTop(panel) - rest).toBeGreaterThan(0)

		expect(readTop(panel) - rest).toBeLessThan(10)

		const second = makeFinger(tap)

		second('touchstart', 50, 300, 700)

		second('touchmove', 50, 285, 710)

		expect(second('touchmove', 50, 260, 720).defaultPrevented).toBe(false)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)
	})

	it('ends the return near the rest, and gives a caught panel back to a pinch', async () => {
		const { panel, rest } = await openPanel()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, 162, 200)

		finger('touchend', 50, 162, 600)

		const steps = panel
			.getAnimations()
			.flatMap(({ effect }) => (effect instanceof KeyframeEffect ? effect.getKeyframes() : []))

		const [, percent] = /calc\(([\d.]+)%/.exec(String(steps.at(-2)?.translate)) ?? []

		// The last visible step is a fraction of a pixel, and no frame waits below it.
		expect((Number(percent) / 100) * panel.offsetHeight).toBeGreaterThan(0.49)

		makeFinger(screen.getByText('Swipe'))('touchstart', 50, 300, 700)

		expect(panel.getAnimations()).toEqual([])

		makeFinger(screen.getByText('Swipe'), 2)('touchstart', 90, 300, 710)

		expect(panel.getAnimations()).toHaveLength(1)

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)
	})

	it.each([
		{ time: 60, name: 'in the middle' },
		// The return ended, and the browser has not reported the end yet.
		{ time: 5000, name: 'at the end' },
	])('stops a return $name under a finger on a scrolled body', async ({ time }) => {
		const { panel, rest } = await openPanel()

		const title = makeFinger(screen.getByText('Swipe'))

		title('touchstart', 50, 100, 0)

		title('touchmove', 50, 112, 100)

		title('touchmove', 50, 212, 200)

		title('touchend', 50, 212, 600)

		const body = getSlot(panel, 'drawer-body')

		body.scrollTop = 20

		expect(body.scrollTop).toBe(20)

		for (const animation of panel.getAnimations()) animation.currentTime = time

		const place = time === 60 ? readTop(panel) : rest

		makeFinger(screen.getByText('Tap'))('touchstart', 50, 300, 700)

		expect(panel.getAnimations()).toEqual([])

		expect(Math.abs(readTop(panel) - place)).toBeLessThanOrEqual(1)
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

	/** Opens the panel, and stops its slide in at `time` ms. */
	async function openHalfway(time: number, onOpenChange?: (open: boolean) => void) {
		renderUI(<Probe onOpenChange={onOpenChange} />)

		const panel = getSlot(document, 'drawer')

		await waitFor(() => expect(panel.getAnimations()).toHaveLength(1))

		for (const animation of panel.getAnimations()) {
			animation.pause()

			animation.currentTime = time
		}

		return { panel, start: readTop(panel) }
	}

	it('takes a panel that still slides in, and closes it from there', async () => {
		const { panel, start } = await openHalfway(100)

		expect(start).toBeGreaterThan(window.innerHeight / 2 + 10)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 500, 0)

		expect(Math.abs(readTop(panel) - start)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchmove', 50, 512, 10)

		finger('touchmove', 50, 540, 26)

		expect(Math.abs(readTop(panel) - start - 40)).toBeLessThanOrEqual(HALF_PIXEL)

		finger('touchend', 50, 540, 28)

		const tops: number[] = []

		await sampleMotionFrames(() => {
			if (panel.isConnected) tops.push(readTop(panel))

			return panelIsGone()
		}, Boolean)

		// It goes only down from the finger.
		expect(tops.every((top, index) => top >= (tops[index - 1] ?? start) - HALF_PIXEL)).toBe(true)
	})

	it('goes on to its rest after a tap during the slide in', async () => {
		const onOpenChange = vi.fn()

		const { panel } = await openHalfway(200, onOpenChange)

		const finger = makeFinger(screen.getByText('Tap'))

		finger('touchstart', 50, 500, 0)

		// The browser then clicks the control under the finger.
		expect(finger('touchend', 50, 500, 60).defaultPrevented).toBe(false)

		await waitForOverlayRest(panel)

		expect(readTop(panel)).toBeCloseTo(window.innerHeight / 2, 0)

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('asks for no close when a finger takes the thrown panel back at once', async () => {
		const onOpenChange = vi.fn()

		const { panel, rest } = await openPanel(<Probe onOpenChange={onOpenChange} />)

		flick()

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 200, 60)

		await frames(3)

		finger('touchend', 50, 200, 200)

		await waitForOverlayRest(panel)

		expect(readTop(panel)).toBeCloseTo(rest, 0)

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('goes on at the speed of the finger, and does not turn back up', async () => {
		const { panel } = await openPanel()

		const finger = makeFinger(screen.getByText('Swipe'))

		const end = 112 + panel.offsetHeight * 0.8

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 100)

		finger('touchmove', 50, end, 400)

		finger('touchmove', 50, end - 8, 440)

		// The finger goes up at 0.2 px per ms, past the half.
		finger('touchend', 50, end - 8, 441)

		const slow = readSlide(panel)

		expect(slow.every((place, index) => place >= (slow[index - 1] ?? 0))).toBe(true)

		finger('touchstart', 50, 100, 500)

		finger('touchmove', 50, 112, 510)

		finger('touchmove', 50, 152, 542)

		finger('touchend', 50, 152, 544)

		// The finger goes down at more than 1 px per ms, so it covers 8 px in a step.
		const [first = 0, second = 0] = readSlide(panel)

		expect(second - first).toBeGreaterThan(6)
	})

	it('is not for a Sheet on the bottom edge', async () => {
		const { panel, rest } = await openPanel(
			<Sheet defaultOpen>
				<SheetPanel side="bottom">
					<SheetTitle>Swipe</SheetTitle>
				</SheetPanel>
			</Sheet>,
			'sheet',
		)

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100)

		expect(finger('touchmove', 50, 112).defaultPrevented).toBe(false)

		finger('touchmove', 50, 162)

		expect(readTop(panel)).toBe(rest)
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

	it.each([
		['', false],
		[' and another transition of the page waits', true],
	])('springs back while a form with unsaved work asks%s', async (_, waits) => {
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

		if (waits) {
			const work = deferred()

			onTestFinished(() => work.resolve())

			startTransition(() => work.promise)
		}

		const finger = makeFinger(screen.getByText('Swipe'))

		finger('touchstart', 50, 100, 0)

		finger('touchmove', 50, 112, 10)

		finger('touchmove', 50, 212, 60)

		finger('touchend', 50, 212, 61)

		// The check holds the close, so the panel goes to its rest and not off the edge.
		expect(readSlide(panel).at(-1)).toBeCloseTo(0)

		await waitFor(() => expect(screen.getByText('Discard unsaved changes?')).toBeVisible())

		await expect.poll(() => panel.getAnimations().length).toBe(0)

		expect(Math.abs(readTop(panel) - rest)).toBeLessThanOrEqual(HALF_PIXEL)
	})
})
