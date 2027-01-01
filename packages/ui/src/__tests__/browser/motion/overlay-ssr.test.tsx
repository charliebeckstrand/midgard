import { Activity } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { act, attach, bySlot, present, renderUI, waitFor } from '../../helpers'
import { frames, nextPaint } from '../../helpers/frames'
import { hydrateServerRender, serverMarkup } from '../../helpers/hydrate'
import { pull, readDim } from '../helpers/drawer-swipe'
import { sampleMotionFrames, waitForOverlayRest } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/**
 * Real-Motion check of an overlay that is open in the server render. The other
 * suites mock `motion/react`, and the mock plays no entrance on a mount.
 *
 * The overlay is part of the page: it is in the server HTML, so it paints with
 * the page, and it stays at rest through hydration. A later open plays the
 * enter, and a close plays the exit.
 *
 * This project mocks `@floating-ui/react`, and the mock renders `FloatingPortal`
 * in place. `browser/floating-ui/overlay-ssr-portal.test.tsx` holds the move
 * into the real portal.
 */
const panel = () => present(bySlot(document.body, 'drawer'), '[data-slot="drawer"]')

const backdrop = () =>
	present(bySlot(document.body, 'overlay-backdrop'), '[data-slot="overlay-backdrop"]')

/** The distance of the top of `node` from its place at rest, on the bottom edge of the window. */
const offset = (node: HTMLElement) =>
	Math.round(node.getBoundingClientRect().bottom - window.innerHeight)

/**
 * The largest offset of the panel over each frame of the Motion frame loop,
 * from the change that `during` makes until `done` holds. A loaded machine can
 * start a slide some frames late, so a case reads each frame and not one fixed frame.
 */
async function travel(done: () => boolean, during: () => void): Promise<number> {
	let largest = 0

	await sampleMotionFrames(
		() => {
			const node = bySlot(document.body, 'drawer')

			if (node) largest = Math.max(largest, offset(node))

			return done()
		},
		(finished) => finished,
		{ during: async () => during(), deadline: budget(3000) },
	)

	return largest
}

/** Whether the panel is at rest: the slide leaves no style as it lands. */
const atRest = () => bySlot(document.body, 'drawer')?.style.cssText === ''

const gone = () => bySlot(document.body, 'drawer') === null

const drawer = (open: boolean, onOpenComplete?: () => void) => (
	<Drawer open={open} onOpenChange={() => {}}>
		<DrawerPanel aria-label="Restored" onOpenComplete={onOpenComplete}>
			<button type="button">inside</button>
		</DrawerPanel>
	</Drawer>
)

/** The drawer, with a dialog that opens over it. */
const stack = (open: boolean, dialog: boolean) => (
	<>
		{drawer(open)}
		<Dialog open={dialog} onOpenChange={() => {}}>
			<DialogPanel aria-label="Upper">Upper</DialogPanel>
		</Dialog>
	</>
)

/** Puts the server HTML of `ui` in the document, as a load paints it before hydration. */
function serve(ui: React.ReactElement) {
	const container = attach(serverMarkup(ui))

	return container
}

describe('Overlay open in the server render (real Motion)', () => {
	it('paints the panel and its backdrop at rest with the server HTML', async () => {
		const container = serve(drawer(true))

		await nextPaint()

		expect(container.contains(panel())).toBe(true)

		expect(offset(panel())).toBe(0)

		expect(Number(getComputedStyle(backdrop()).opacity)).toBe(1)
	})

	it('keeps the panel at rest through hydration', async () => {
		const { onRecoverableError, consoleError } = hydrateServerRender(drawer(true))

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		await nextPaint()

		expect(offset(panel())).toBe(0)

		expect(Number(getComputedStyle(backdrop()).opacity)).toBe(1)
	})

	it('plays the exit, and the enter of each later open', async () => {
		const onOpenComplete = vi.fn()

		const { onRecoverableError, consoleError, root } = hydrateServerRender(
			drawer(true, onOpenComplete),
		)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		await nextPaint()

		const exit = await travel(gone, () => act(() => root.render(drawer(false, onOpenComplete))))

		// The panel stays for its exit and slides out.
		expect(exit).toBeGreaterThan(0)

		// The restore ran no entrance, so it landed no arrival.
		expect(onOpenComplete).not.toHaveBeenCalled()

		const enter = await travel(atRest, () => act(() => root.render(drawer(true, onOpenComplete))))

		expect(enter).toBeGreaterThan(0)

		await waitFor(() => expect(onOpenComplete).toHaveBeenCalledOnce())
	})

	it('gives its dim to the page when a dialog opens over it', async () => {
		const page = attach(document.createElement('main'))

		const { root } = hydrateServerRender(stack(true, false))

		await nextPaint()

		const scrim = backdrop()

		expect(getComputedStyle(scrim).backdropFilter).not.toBe('none')

		act(() => root.render(stack(true, true)))

		const upper = present(bySlot(document.body, 'dialog'), '[data-slot="dialog"]')

		await waitForOverlayRest(upper)

		// The page is dim once: the scrim of the drawer paints nothing.
		expect(readDim(page)).toBe(0.5)

		expect(getComputedStyle(scrim).backdropFilter).toBe('none')

		expect(getComputedStyle(scrim).backgroundColor).toBe('rgba(0, 0, 0, 0)')

		expect(upper).not.toHaveAttribute('data-page-dim')
	})

	it('fades its scrim when a dialog opens as it closes', async () => {
		const { root } = hydrateServerRender(stack(true, false))

		await nextPaint()

		const scrim = backdrop()

		act(() => root.render(stack(false, true)))

		await waitFor(() => expect(scrim.getAnimations()).not.toHaveLength(0))
	})

	it('stays at rest, and reports no arrival, when an Activity shows it again', async () => {
		const onOpenComplete = vi.fn()

		const activity = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>{drawer(true, onOpenComplete)}</Activity>
		)

		const { root } = hydrateServerRender(activity('visible'))

		await nextPaint()

		act(() => root.render(activity('hidden')))

		act(() => root.render(activity('visible')))

		// A travel starts after the paint, and one with no distance ends at once.
		await frames(3)

		expect(offset(panel())).toBe(0)

		expect(onOpenComplete).not.toHaveBeenCalled()
	})

	it('reports no arrival when a swipe gives it back, also after an Activity shows it again', async () => {
		const onOpenComplete = vi.fn()

		const activity = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>
				<Drawer defaultOpen>
					<DrawerPanel height="half" onOpenComplete={onOpenComplete}>
						<DrawerTitle>Swipe</DrawerTitle>
					</DrawerPanel>
				</Drawer>
			</Activity>
		)

		const { root } = hydrateServerRender(activity('visible'))

		await nextPaint()

		pull(0.2, panel().offsetHeight).lift()

		await waitForOverlayRest(panel())

		expect(offset(panel())).toBe(0)

		expect(onOpenComplete).not.toHaveBeenCalled()

		pull(0.2, panel().offsetHeight, 1000).lift()

		act(() => root.render(activity('hidden')))

		act(() => root.render(activity('visible')))

		await waitForOverlayRest(panel())

		expect(offset(panel())).toBe(0)

		expect(onOpenComplete).not.toHaveBeenCalled()
	})

	it('slides in a panel that mounts open on the client', async () => {
		const enter = await travel(atRest, () => renderUI(drawer(true)))

		expect(enter).toBeGreaterThan(0)
	})
})
