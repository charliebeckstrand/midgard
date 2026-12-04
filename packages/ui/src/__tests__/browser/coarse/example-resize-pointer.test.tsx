import { describe, expect, it } from 'vitest'
import { ExampleFrame } from '../../../docs/kit/example/example.tsx'
import type { ExampleMeta } from '../../../docs/plugin/examples.ts'
import { getSlot, present, renderUI } from '../../helpers'
import { frame, nextPaint } from '../../helpers/frames'

const META: ExampleMeta = {
	title: 'Basic',
	id: 'basic',
	files: ['basic.tsx'],
	code: () => new Promise(() => {}),
}

/** A primary touch pointer at `x`, `y`. */
function touchPointer(type: string, x: number, y: number): PointerEvent {
	return new PointerEvent(type, {
		bubbles: true,
		cancelable: true,
		pointerType: 'touch',
		pointerId: 7,
		isPrimary: true,
		button: 0,
		clientX: x,
		clientY: y,
	})
}

/**
 * Sends the pointer events of a touch on `target` that ends `dx` px and `dy`
 * px from its middle. As in a browser, the microtasks run after each event, so React
 * commits the update of each event before the next event. A touch holds its
 * pointer on the element that it pressed, so each event goes to `target` and
 * bubbles to the window, where the drag listens.
 */
async function touch(target: HTMLElement, dx = 0, dy = 0) {
	const box = target.getBoundingClientRect()

	const x = box.left + box.width / 2

	const y = box.top + box.height / 2

	const dispatch = async (event: PointerEvent) => {
		target.dispatchEvent(event)

		await Promise.resolve()
	}

	await dispatch(touchPointer('pointerdown', x, y))

	if (dx !== 0 || dy !== 0) {
		await dispatch(touchPointer('pointermove', x + dx, y + dy))

		// A finger lifts in a later frame than its move, so the move renders first.
		await frame()
	}

	await dispatch(touchPointer('pointerup', x + dx, y + dy))
}

function renderFrame(viewport: boolean) {
	const { container } = renderUI(
		<div style={{ width: 360 }}>
			<ExampleFrame meta={META} viewport={viewport}>
				<span>Instance</span>
			</ExampleFrame>
		</div>,
	)

	return container
}

/**
 * Keeps each size readout that mounts in `container` until the case reads
 * the list. The readout can mount and unmount between two checks.
 */
function watchReadouts(container: HTMLElement): () => Node[] {
	const mounts: Node[] = []

	const observer = new MutationObserver((records) => {
		for (const record of records) mounts.push(...record.addedNodes)
	})

	observer.observe(container, { childList: true, subtree: true })

	return () => {
		observer.disconnect()

		return mounts.filter(
			(node) => node instanceof HTMLElement && node.dataset.slot === 'example-size',
		)
	}
}

/**
 * A double tap on a grip of a docs example frame puts the frame back at its
 * default size, as a double click does in `browser/example-resize-pointer.test.tsx`.
 * The grip takes the whole touch, so the browser makes no `dblclick` from the
 * taps. Thus each case sends the pointer events of the taps, and no `dblclick`.
 * A finger moves a few px before it lifts, so each tap drifts, and a tap shows
 * no size.
 */
describe('ExampleFrame resize pointer on a touch screen (real browser)', () => {
	it('puts the frame back at its default width on a double tap of the grip', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const frame = present(getSlot(container, 'example-resize').parentElement, 'the example frame')

		const grip = getSlot(container, 'example-resize-grip')

		const start = frame.getBoundingClientRect().width

		await touch(grip, -100)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBeLessThan(start - 50)

		const readouts = watchReadouts(container)

		await touch(grip, 3)

		await touch(grip, 3)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBe(start)

		expect(frame.style.width).toBe('')

		expect(readouts()).toEqual([])
	})

	it('puts the viewport back at its default height on a double tap of the bottom grip', async () => {
		const container = renderFrame(true)

		await nextPaint()

		const area = present(
			getSlot(container, 'example-resize-height').previousElementSibling,
			'the area',
		)

		const grip = getSlot(container, 'example-resize-height-grip')

		const start = area.getBoundingClientRect().height

		await touch(grip, 0, -100)

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBeLessThan(start - 50)

		await touch(grip, 0, 3)

		await touch(grip, 0, 3)

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBe(start)
	})
})
