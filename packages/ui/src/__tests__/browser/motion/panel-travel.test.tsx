import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import type { SheetPanelProps } from '../../../components/sheet'
import { Sheet, SheetPanel } from '../../../components/sheet'
import type { PanelEdge } from '../../../primitives/panel/panel-travel'
import { createPanelTravel } from '../../../primitives/panel/panel-travel'
import { k } from '../../../recipes/kata/panel'
import { attach, getSlot, renderUI, waitFor } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { readDim } from '../helpers/drawer-swipe'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'

/**
 * One motion moves the panel of an overlay and the dim under it. The panel goes the
 * full distance at an open and at a close, and the dim has the share of the panel
 * that shows, in each frame.
 *
 * Real animations are necessary, because the double of the other projects takes no
 * time.
 */

const drawer = (open: boolean, children: ReactNode = 'Body') => (
	<Drawer open={open} onOpenChange={() => {}}>
		<DrawerPanel aria-label="Panel" height="half">
			{children}
		</DrawerPanel>
	</Drawer>
)

const sheet =
	(side: SheetPanelProps['side'], dir: 'ltr' | 'rtl' = 'ltr') =>
	(open: boolean) => (
		<div dir={dir}>
			<Sheet open={open} onOpenChange={() => {}}>
				<SheetPanel aria-label="Panel" side={side}>
					Body
				</SheetPanel>
			</Sheet>
		</div>
	)

const dialog = (open: boolean) => (
	<Dialog open={open} onOpenChange={() => {}}>
		<DialogPanel aria-label="Panel">Body</DialogPanel>
	</Dialog>
)

/** How much of `panel` is in the view, or how opaque it is when it fades. */
function readShown(panel: Element) {
	const { top, right, bottom, left, width, height } = panel.getBoundingClientRect()

	const x = Math.max(0, Math.min(right, innerWidth) - Math.max(left, 0)) / width

	const y = Math.max(0, Math.min(bottom, innerHeight) - Math.max(top, 0)) / height

	return x * y * Number(getComputedStyle(panel).opacity)
}

const readPanel = () => document.querySelector('[data-slot="overlay"] > [id]')

const getPanel = () => readPanel() as Element

/** The shown share of the panel, and of the dim of `page`, in each frame until `ended`. */
async function sampleTravel(page: Element, ended: () => boolean) {
	const samples: { shown: number; dim: number; x: number; y: number }[] = []

	await sampleMotionFrames(() => {
		const panel = readPanel()

		if (panel) {
			const { x, y } = panel.getBoundingClientRect()

			samples.push({ shown: readShown(panel), dim: readDim(page) / 0.5, x, y })
		}

		return ended()
	}, Boolean)

	return samples
}

/** Whether the panel of the page is at its rest, with no layer. */
const isAtRest = () => (readPanel() as HTMLElement | null)?.style.cssText === ''

describe('the travel of a panel and its dim', () => {
	it.each([
		['a drawer', (open: boolean) => drawer(open), [0, 1]],
		['a sheet on the right', sheet('right'), [1, 0]],
		['a sheet on the left', sheet('left'), [-1, 0]],
		['a sheet at the start', sheet('start'), [-1, 0]],
		['a sheet at the end', sheet('end'), [1, 0]],
		['a sheet at the start of a right-to-left page', sheet('start', 'rtl'), [1, 0]],
		['a sheet at the end of a right-to-left page', sheet('end', 'rtl'), [-1, 0]],
		['a sheet at the top', sheet('top'), [0, -1]],
		['a sheet at the bottom', sheet('bottom'), [0, 1]],
		['a dialog', dialog, [0, 0]],
	])('goes the full way in and out together, for %s', async (_, render, way) => {
		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(render(true))

		const enter = await sampleTravel(page, isAtRest)

		rerender(render(false))

		const exit = await sampleTravel(page, () => readPanel() === null)

		// The first frame shows no panel and no dim, and the last one shows them whole.
		expect(enter[0]).toMatchObject({ shown: 0, dim: 0 })

		expect(enter.at(-1)).toMatchObject({ shown: 1, dim: 1 })

		expect(enter.filter(({ shown }) => shown > 0.02 && shown < 0.98).length).toBeGreaterThan(4)

		expect(exit[0]).toMatchObject({ shown: 1, dim: 1 })

		expect(exit.filter(({ shown }) => shown > 0.02 && shown < 0.98).length).toBeGreaterThan(4)

		// The panel leaves at speed: no frame waits at the edge.
		expect(exit.filter(({ shown }) => shown > 0 && shown < 0.02).length).toBeLessThan(3)

		for (const { shown, dim } of [...enter, ...exit]) expect(dim).toBeCloseTo(shown, 1)

		// The panel comes from its own edge, and it leaves over the same edge.
		const rest = exit[0] ?? { x: 0, y: 0 }

		for (const { x, y } of [enter[0], exit.at(-1)].filter((sample) => sample !== undefined)) {
			expect([Math.sign(x - rest.x), Math.sign(y - rest.y)]).toEqual(way)
		}

		// Each travel goes one way.
		for (const [index, { shown }] of enter.entries()) {
			expect(shown).toBeGreaterThanOrEqual((enter[index - 1]?.shown ?? 0) - 0.001)
		}

		for (const [index, { shown }] of exit.entries()) {
			expect(shown).toBeLessThanOrEqual((exit[index - 1]?.shown ?? 1) + 0.001)
		}
	})

	it('moves a dim that came while the panel was open', async () => {
		const page = attach(document.createElement('main'))

		const render = (open: boolean, backdrop: boolean) => (
			<Drawer open={open} onOpenChange={() => {}}>
				<DrawerPanel aria-label="Panel" height="half" backdrop={backdrop}>
					Body
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(render(true, false))

		await waitForOverlayRest(getSlot(document, 'drawer'))

		rerender(render(true, true))

		rerender(render(false, true))

		const exit = await sampleTravel(page, () => readPanel() === null)

		expect(exit.some(({ dim }) => dim > 0.1 && dim < 0.9)).toBe(true)

		for (const { shown, dim } of exit) expect(dim).toBeCloseTo(shown, 1)
	})

	it('holds the page of an open overlay under a second one', async () => {
		const page = attach(document.createElement('main'))

		const stack = (upper: boolean) => (
			<>
				{dialog(true)}
				<Drawer open={upper} onOpenChange={() => {}}>
					<DrawerPanel aria-label="Upper">Upper</DrawerPanel>
				</Drawer>
			</>
		)

		const { rerender } = renderUI(stack(false))

		await waitForOverlayRest(getSlot(document, 'dialog'))

		const lower = getSlot(document, 'dialog')

		const layers = new Set<boolean>()

		const readDims = async (ended: () => boolean) => {
			const dims = { page: new Set<number>(), lower: new Set<number>() }

			await sampleMotionFrames(() => {
				dims.page.add(readDim(page))

				dims.lower.add(readDim(lower))

				layers.add(page.hasAttribute('data-page-dim-held'))

				return ended()
			}, Boolean)

			return dims
		}

		rerender(stack(true))

		const enter = await readDims(() => readDim(lower) === 0.5)

		rerender(stack(false))

		const exit = await readDims(() => !lower.hasAttribute('data-page-dim'))

		// The page has its dim already, and the overlay under the drawer gets it with the drawer.
		expect([...enter.page, ...exit.page].every((dim) => dim === 0.5)).toBe(true)

		// The page does not change, so it takes no layer of its own.
		expect([...layers]).toEqual([false])

		expect(enter.lower.size).toBeGreaterThan(4)

		expect(exit.lower.size).toBeGreaterThan(4)
	})

	it('goes on with an exit while a second overlay closes before it starts', async () => {
		const page = attach(document.createElement('main'))

		const stack = (lower: boolean, upper: boolean) => (
			<>
				{drawer(lower)}
				{dialog(upper)}
			</>
		)

		const { rerender } = renderUI(stack(true, false))

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		rerender(stack(false, false))

		await waitFor(() => expect(page.getAnimations()).toHaveLength(1))

		// The exit stays in its middle until the second overlay is gone.
		const exit = [...panel.getAnimations(), ...page.getAnimations()]

		for (const animation of exit) animation.pause()

		rerender(stack(false, true))

		rerender(stack(false, false))

		await waitFor(() => expect(document.querySelector('[data-slot="dialog"]')).toBeNull())

		expect(exit.map(({ playState }) => playState)).toEqual(['paused', 'paused'])

		for (const animation of exit) animation.play()

		await waitFor(() => expect(readPanel()).toBeNull())

		expect(readDim(page)).toBe(0)
	})
})

describe('the start of the travel', () => {
	/** Takes 150 ms to render, as the page of an app can. */
	function SlowPage({ open }: { open: boolean }) {
		const end = performance.now() + 150

		while (performance.now() < end);

		return <p>{open ? 'open' : 'closed'}</p>
	}

	// The first frame after an open mounts and paints the panel, and the first frame
	// after a close can render the page. An animation that starts in the commit runs
	// during that frame, and the reader sees it start in its middle.
	it('waits for the frame of the commit, so a slow page skips no part of the slide', async () => {
		const page = attach(document.createElement('main'))

		const render = (open: boolean) => (
			<>
				<SlowPage open={open} />
				{drawer(open)}
			</>
		)

		const { rerender } = renderUI(render(true))

		await nextPaint()

		const panel = getSlot(document, 'drawer')

		expect([...panel.getAnimations(), ...page.getAnimations()]).toEqual([])

		// The first frame paints the two layers that the travel moves.
		expect(getComputedStyle(panel).willChange).toBe('translate')

		expect(getComputedStyle(page).willChange).toBe('filter')

		await waitForOverlayRest(panel)

		rerender(render(false))

		await nextPaint()

		expect([...panel.getAnimations(), ...page.getAnimations()]).toEqual([])

		expect(getComputedStyle(panel).willChange).toBe('translate')

		expect(getComputedStyle(page).willChange).toBe('filter')

		const exit = await sampleTravel(page, () => readPanel() === null)

		expect(exit.find(({ shown }) => shown < 1)?.shown).toBeGreaterThan(0.8)
	})

	it('slides in again when its container changes during the slide', async () => {
		const [first, second] = [0, 1].map(() => {
			const box = attach(document.createElement('div'))

			box.style.cssText = 'position: relative; height: 300px; overflow: hidden'

			return box
		})

		const render = (container?: HTMLElement) => (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Panel" height="half" container={container}>
					Body
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(render(first))

		await waitFor(() => expect(readPanel()?.getAnimations()).toHaveLength(1))

		rerender(render(second))

		const panel = getSlot(document, 'drawer')

		expect(second?.contains(panel)).toBe(true)

		await waitFor(() => expect(panel.getAnimations()).toHaveLength(1))

		const scrim = getSlot(document, 'overlay-backdrop')

		// The scrim goes on with the new panel.
		expect(Number(getComputedStyle(scrim).opacity)).toBeLessThan(0.5)

		await waitForOverlayRest(panel)

		expect(Number(getComputedStyle(scrim).opacity)).toBe(1)
	})

	it.each([
		['drawer', (open: boolean) => drawer(open)],
		['dialog', dialog],
	])(
		'shows nothing of a %s that closes before it starts, and still takes the time of an exit',
		async (_, render) => {
			const page = attach(document.createElement('main'))

			const { rerender } = renderUI(render(true))

			const panel = readPanel()

			rerender(render(false))

			const exit: number[] = []

			await sampleMotionFrames(
				() => {
					const now = readPanel()

					if (now) exit.push(readShown(now), readDim(page))

					return panel?.getAnimations().length
				},
				(count) => count === 1,
			)

			const { length } = exit

			exit.push(
				...(await sampleTravel(page, () => readPanel() === null)).flatMap(({ shown, dim }) => [
					shown,
					dim,
				]),
			)

			expect(exit.length).toBeGreaterThan(length)

			expect(new Set(exit)).toEqual(new Set([0]))
		},
	)

	it('arrives again, and does not move, when it opens again before its exit starts', async ({
		signal,
	}) => {
		const onOpenComplete = vi.fn()

		const render = (open: boolean) => (
			<Drawer open={open} onOpenChange={() => {}}>
				<DrawerPanel aria-label="Panel" onOpenComplete={onOpenComplete}>
					Body
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(render(true))

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		signal.throwIfAborted()

		const animate = vi.spyOn(Element.prototype, 'animate')

		rerender(render(false))

		rerender(render(true))

		await waitForOverlayRest(panel)

		expect(onOpenComplete).toHaveBeenCalledTimes(2)

		expect(animate).not.toHaveBeenCalled()

		expect(readShown(panel)).toBe(1)
	})

	it('completes the close of a panel that opens and closes again in its exit', async () => {
		const onCloseComplete = vi.fn()

		const render = (open: boolean) => (
			<Drawer open={open} onOpenChange={() => {}}>
				<DrawerPanel aria-label="Panel" onCloseComplete={onCloseComplete}>
					Body
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(render(true))

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		rerender(render(false))

		await waitFor(() => expect(panel.getAnimations()).toHaveLength(1))

		rerender(render(true))

		rerender(render(false))

		await waitFor(() => expect(readPanel()).toBeNull())

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('keeps a panel that opens again when its exit ends', async () => {
		const onCloseComplete = vi.fn()

		const render = (open: boolean) => (
			<Drawer open={open} onOpenChange={() => {}}>
				<DrawerPanel aria-label="Panel" onCloseComplete={onCloseComplete}>
					Body
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(render(true))

		const panel = getSlot(document, 'drawer')

		await waitForOverlayRest(panel)

		rerender(render(false))

		await waitFor(() => expect(panel.getAnimations()).toHaveLength(1))

		rerender(render(true))

		// The exit ends before the enter starts.
		for (const animation of panel.getAnimations()) animation.finish()

		await waitForOverlayRest(panel)

		expect(getSlot(document, 'drawer')).toBe(panel)

		expect(readShown(panel)).toBe(1)

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})

describe('the box that a panel slides from', () => {
	// The panel is in an element with a transform, which is its `offsetParent`, as an
	// item of a list is during its layout animation. The box is not at the page origin.
	it.each<[PanelEdge, string]>([
		['top', '0px calc(-100% - 51px)'],
		['bottom', '0px calc(100% + 131px)'],
		['left', 'calc(-100% - 31px)'],
		['right', 'calc(100% + 231px)'],
	])('hides the panel past the %s edge of the box, over each gap', (edge, translate) => {
		const box = attach(document.createElement('div'))

		box.style.cssText = 'position: fixed; top: 7px; left: 9px; width: 300px; height: 200px'

		const item = document.createElement('div')

		item.style.cssText =
			'position: absolute; top: 40px; left: 20px; width: 60px; height: 40px; transform: translateY(5px)'

		const panel = document.createElement('div')

		panel.style.cssText = 'position: absolute; top: 10px; left: 10px; width: 40px; height: 20px'

		item.append(panel)

		box.append(item)

		const travel = createPanelTravel({
			readEdge: () => edge,
			readBox: () => box,
			readReducedMotion: () => false,
			motion: k.motion,
		})

		const stop = travel.open(panel, () => {}, false)

		expect(panel.style.translate).toBe(translate)

		stop()
	})
})

describe('the start of a travel', () => {
	/** The time in ms that `panel` waits at the start of its travel. */
	function readWait(panel: Element) {
		const [animation] = panel.getAnimations()

		const { effect } = animation as Animation

		const places = (effect as KeyframeEffect)
			.getKeyframes()
			.map(({ translate, opacity }) => `${translate} ${opacity}`)

		const moves = places.findIndex((place) => place !== places[0])

		return ((moves - 1) / (places.length - 1)) * Number(effect?.getTiming().duration)
	}

	const isMoving = () => (readPanel()?.getAnimations().length ?? 0) > 0

	// Read the animation clock so a slow test worker cannot change the result.
	it('opens a drawer in under 400 ms and keeps the first frame still', async () => {
		renderUI(drawer(true))

		await expect.poll(isMoving).toBe(true)

		const panel = getPanel()

		const [animation] = panel.getAnimations()

		expect(readWait(panel)).toBeCloseTo(33, 0)

		expect(Number(animation?.effect?.getTiming().duration)).toBeLessThan(400)
	})

	it('keeps the usual spring when a drawer returns from a swipe or reverses an exit', async () => {
		const panel = attach(document.createElement('div'))

		panel.dataset.slot = 'drawer'
		panel.style.cssText = 'position: fixed; bottom: 0; width: 40px; height: 400px'

		const travel = createPanelTravel({
			readEdge: () => 'bottom',
			readReducedMotion: () => false,
			motion: k.motion,
		})

		travel.open(panel, () => {}, true)

		travel.drag(200)

		travel.go('rest')

		expect(Number(panel.getAnimations()[0]?.effect?.getTiming().duration)).toBeGreaterThan(400)

		travel.grab()

		travel.drag(0)

		travel.go('hidden')

		// Hold the exit well away from both ends so the distance back is the same on a slow machine.
		const exit = panel.getAnimations()[0] as Animation

		exit.pause()

		exit.currentTime = Number(exit.effect?.getTiming().duration) * 0.75

		travel.open(panel, () => {}, false)

		await expect.poll(() => panel.getAnimations()[0]).not.toBe(exit)

		expect(Number(panel.getAnimations()[0]?.effect?.getTiming().duration)).toBeGreaterThan(400)
	})

	it.each([
		['a panel that slides', (open: boolean) => drawer(open)],
		['a panel that fades', dialog],
	])('waits at an open and at a close, for %s', async (_, render) => {
		const { rerender } = renderUI(render(true))

		await expect.poll(isMoving).toBe(true)

		expect(readWait(getPanel())).toBeCloseTo(33, 0)

		await expect.poll(isAtRest).toBe(true)

		rerender(render(false))

		await expect.poll(isMoving).toBe(true)

		expect(readWait(getPanel())).toBeCloseTo(33, 0)
	})

	it('waits for a panel that a finger lets go with no speed, and not for one in motion', async () => {
		const box = attach(document.createElement('div'))

		box.style.cssText = 'position: relative; width: 40px; height: 200px'

		const panel = document.createElement('div')

		panel.style.cssText = 'height: 200px'

		box.append(panel)

		const travel = createPanelTravel({
			readEdge: () => 'bottom',
			readReducedMotion: () => false,
			motion: k.motion,
		})

		travel.open(panel, () => {}, true)

		travel.drag(100)

		travel.go('hidden')

		expect(readWait(panel)).toBeCloseTo(33, 0)

		travel.grab()

		travel.go('hidden', 500)

		expect(readWait(panel)).toBe(0)

		const [thrown] = panel.getAnimations()

		travel.open(panel, () => {}, false)

		await expect.poll(() => panel.getAnimations()[0] !== thrown).toBe(true)

		expect(readWait(panel)).toBe(0)
	})
})

describe('the close of a panel that a finger threw', () => {
	/** A panel that a throw took off its edge. */
	async function throwPanel() {
		const panel = attach(document.createElement('div'))

		panel.style.cssText = 'position: fixed; bottom: 0; width: 40px; height: 20px'

		const travel = createPanelTravel({
			readEdge: () => 'bottom',
			readReducedMotion: () => false,
			motion: k.motion,
		})

		travel.open(panel, () => {}, true)

		await new Promise<void>((resolve) => travel.go('hidden', 0, resolve))

		return travel
	}

	it('ends at once, but not after its stop', async () => {
		const travel = await throwPanel()

		const stopped = vi.fn()

		travel.close(stopped)()

		const gone = vi.fn()

		travel.close(gone)

		await Promise.resolve()

		expect(gone).toHaveBeenCalledOnce()

		expect(stopped).not.toHaveBeenCalled()
	})

	it('takes an exit again after the panel came back', async () => {
		const travel = await throwPanel()

		await new Promise<void>((resolve) => travel.go('rest', 0, resolve))

		const gone = vi.fn()

		travel.close(gone)

		await Promise.resolve()

		expect(gone).not.toHaveBeenCalled()

		await waitFor(() => expect(gone).toHaveBeenCalledOnce())
	})
})
