import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ExampleFrame } from '../../docs/kit/example/example.tsx'
import type { ExampleMeta } from '../../docs/plugin/examples.ts'
import { getSlot, present, renderUI, waitFor } from '../helpers'
import { frames, nextPaint } from '../helpers/frames'

const META: ExampleMeta = {
	title: 'Basic',
	id: 'basic',
	files: ['basic.tsx'],
	code: () => new Promise(() => {}),
}

/** A primary mouse pointer at `x`, `y`, as the drag of a frame reads it. */
function mousePointer(type: string, x: number, y: number): PointerEvent {
	return new PointerEvent(type, {
		bubbles: true,
		cancelable: true,
		pointerType: 'mouse',
		pointerId: 1,
		isPrimary: true,
		button: 0,
		clientX: x,
		clientY: y,
	})
}

/**
 * Presses the middle of `area` with the mouse, and keeps the button down. The
 * gesture listens on the window for the moves and the release. As in a
 * browser, the microtasks run after the press, so React commits the update of
 * the press before the next event.
 */
async function press(area: HTMLElement) {
	const box = area.getBoundingClientRect()

	const x = box.left + box.width / 2

	const y = box.top + box.height / 2

	area.dispatchEvent(mousePointer('pointerdown', x, y))

	await Promise.resolve()

	return {
		move: (dx: number, dy: number) =>
			window.dispatchEvent(mousePointer('pointermove', x + dx, y + dy)),
		release: (dx = 0, dy = 0) => window.dispatchEvent(mousePointer('pointerup', x + dx, y + dy)),
	}
}

function sizeReadout(container: HTMLElement): Element | null {
	return container.querySelector('[data-slot="example-size"]')
}

function renderFrame(viewport = false, width = 800) {
	const { container } = renderUI(
		<div style={{ width }}>
			<ExampleFrame meta={META} viewport={viewport}>
				<span>Instance</span>
			</ExampleFrame>
		</div>,
	)

	const frame = present(getSlot(container, 'example-resize').parentElement, 'the example frame')

	return { container, frame }
}

/**
 * The pointer gestures on the splitters of a docs example frame. A double
 * click puts the frame back at its default size, and the size readout shows
 * only for a press that holds or resizes, not for a click or a double click.
 *
 * Rides the real browser because the sizes come from the layout, and a double
 * click comes from real mouse input. The double tap of a touch screen is in
 * `browser/coarse/example-resize-pointer.test.tsx`.
 */
describe('ExampleFrame resize pointer (real browser)', () => {
	it('puts the frame back at its default width on a double click of the width splitter', async () => {
		const { container, frame } = renderFrame()

		await nextPaint()

		const start = frame.getBoundingClientRect().width

		const drag = await press(getSlot(container, 'example-resize'))

		drag.release(-200)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBeLessThan(start - 100)

		await userEvent.dblClick(getSlot(container, 'example-resize'))

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBe(start)

		expect(frame.style.width).toBe('')
	})

	it('puts the viewport back at its default height on a double click of the height splitter', async () => {
		const { container } = renderFrame(true)

		await nextPaint()

		const area = present(
			getSlot(container, 'example-resize-height').previousElementSibling,
			'the area',
		)

		const start = area.getBoundingClientRect().height

		const drag = await press(getSlot(container, 'example-resize-height'))

		drag.release(0, -100)

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBeLessThan(start - 50)

		await userEvent.dblClick(getSlot(container, 'example-resize-height'))

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBe(start)
	})

	it('keeps the default width after a click of the width splitter', async () => {
		// A column of a fractional width: the frame fills it, and the ceiling of the
		// drag is the width of the column rounded to a whole pixel.
		const { container, frame } = renderFrame(false, 733.4)

		await nextPaint()

		const click = await press(getSlot(container, 'example-resize'))

		click.release()

		await nextPaint()

		// A width in pixels would hold the frame when its column changes.
		expect(frame.style.width).toBe('')
	})

	it('shows no size for a click or a double click', async () => {
		const { container } = renderFrame()

		await nextPaint()

		const area = getSlot(container, 'example-resize')

		const mounts: Node[] = []

		// The readout can mount and unmount between two checks, so the case keeps
		// each node that the frame adds.
		const observer = new MutationObserver((records) => {
			for (const record of records) mounts.push(...record.addedNodes)
		})

		observer.observe(container, { childList: true, subtree: true })

		// The events of a double click, with no task between them. A real double
		// click can take longer than the hold delay on a busy machine, so the case
		// sends the events itself.
		for (let i = 0; i < 2; i++) {
			const click = await press(area)

			click.release()

			await Promise.resolve()
		}

		area.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))

		await frames()

		observer.disconnect()

		const readouts = mounts.filter(
			(node) => node instanceof HTMLElement && node.dataset.slot === 'example-size',
		)

		expect(readouts).toEqual([])
	})

	it('shows the size after a press holds, until the release', async () => {
		const { container } = renderFrame()

		await nextPaint()

		const held = await press(getSlot(container, 'example-resize'))

		await waitFor(() => expect(getSlot(container, 'example-size')).toBeVisible())

		held.release()

		await nextPaint()

		expect(sizeReadout(container)).toBeNull()
	})

	it('shows the size at once when a drag resizes the frame', async () => {
		const { container } = renderFrame()

		await nextPaint()

		const held = await press(getSlot(container, 'example-resize'))

		held.move(-50, 0)

		await frames(2)

		expect(getSlot(container, 'example-size')).toBeVisible()

		held.release(-50, 0)

		await nextPaint()

		expect(sizeReadout(container)).toBeNull()
	})
})
