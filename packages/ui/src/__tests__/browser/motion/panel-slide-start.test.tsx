import { describe, expect, it, vi } from 'vitest'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { Sheet, SheetPanel } from '../../../components/sheet'
import { bySlot, renderUI, waitFor } from '../../helpers'

/**
 * The first frame after an open mounts and paints the panel, and the first frame
 * after a close can render the page. When the slide starts in the commit, its
 * clock runs during that frame, so a slow frame takes most of the slide. The
 * slide must thus start in the frame after it. jsdom has no animation engine, so
 * the browser checks the animations of the panel.
 */

/** Counts the slides that start from now on. A call of the function gives the count. */
function countSlides(): () => number {
	const animate = Element.prototype.animate

	const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
		this: Element,
		keyframes,
		options,
	) {
		return animate.call(this, keyframes, options)
	})

	return () => spy.mock.calls.filter(([keyframes]) => keyframes && 'transform' in keyframes).length
}

/** Resolves after the browser paints the next frame, and before the frame after it. */
function painted(): Promise<void> {
	return new Promise((resolve) => {
		requestAnimationFrame(() => {
			const { port1, port2 } = new MessageChannel()

			port1.onmessage = () => {
				port1.close()

				resolve()
			}

			port2.postMessage(null)
		})
	})
}

describe('the slide of a panel', () => {
	it.each([
		[
			'drawer',
			(open: boolean) => (
				<Drawer open={open} onOpenChange={() => {}}>
					<DrawerPanel aria-label="Panel">Body</DrawerPanel>
				</Drawer>
			),
		],
		[
			'sheet',
			(open: boolean) => (
				<Sheet open={open} onOpenChange={() => {}}>
					<SheetPanel aria-label="Panel">Body</SheetPanel>
				</Sheet>
			),
		],
	])('of a %s starts after the first frame of the open and of the close', async (slot, render) => {
		const slides = countSlides()

		const { rerender } = renderUI(render(true))

		await painted()

		expect(bySlot(document.body, slot)).not.toBeNull()

		expect(slides()).toBe(0)

		await waitFor(() => expect(slides()).toBeGreaterThan(0))

		await waitFor(() => {
			const panel = bySlot(document.body, slot)

			expect(panel?.getAnimations()).toHaveLength(0)

			expect(panel && getComputedStyle(panel).transform).toBe('none')
		})

		const entered = slides()

		rerender(render(false))

		await painted()

		expect(slides()).toBe(entered)

		await waitFor(() => expect(slides()).toBeGreaterThan(entered))

		await waitFor(() => expect(bySlot(document.body, slot)).toBeNull())
	})
})
