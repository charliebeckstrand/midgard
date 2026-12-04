import { describe, expect, it } from 'vitest'
import { ExampleFrame } from '../../../docs/kit/example/example.tsx'
import type { ExampleMeta } from '../../../docs/plugin/examples.ts'
import { getSlot, present, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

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
 * Sends the pointer events of a touch on `target` that ends `dx` px from its
 * middle. As in a browser, the microtasks run after each event, so React
 * commits the update of each event before the next event. A touch holds its
 * pointer on the element that it pressed, so each event goes to `target` and
 * bubbles to the window, where the drag listens.
 */
async function touch(target: HTMLElement, dx = 0) {
	const box = target.getBoundingClientRect()

	const x = box.left + box.width / 2

	const y = box.top + box.height / 2

	const dispatch = async (event: PointerEvent) => {
		target.dispatchEvent(event)

		await Promise.resolve()
	}

	await dispatch(touchPointer('pointerdown', x, y))

	if (dx !== 0) await dispatch(touchPointer('pointermove', x + dx, y))

	await dispatch(touchPointer('pointerup', x + dx, y))
}

/**
 * A double tap on the grip of a docs example frame puts the frame back at its
 * default width, as a double click does in `browser/example-resize-pointer.test.tsx`.
 * The grip takes the whole touch, so the browser makes no `dblclick` from the
 * taps. Thus the case sends the pointer events of the taps, and no `dblclick`.
 */
describe('ExampleFrame resize pointer on a touch screen (real browser)', () => {
	it('puts the frame back at its default width on a double tap of the grip', async () => {
		const { container } = renderUI(
			<div style={{ width: 360 }}>
				<ExampleFrame meta={META}>
					<span>Instance</span>
				</ExampleFrame>
			</div>,
		)

		await nextPaint()

		const frame = present(getSlot(container, 'example-resize').parentElement, 'the example frame')

		const grip = getSlot(container, 'example-resize-grip')

		const start = frame.getBoundingClientRect().width

		await touch(grip, -100)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBeLessThan(start - 50)

		await touch(grip)

		// A finger moves a few px before it lifts. The second tap ends the drag of
		// its press, so the release of that drag sets no width after the reset.
		await touch(grip, 3)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBe(start)

		expect(frame.style.width).toBe('')
	})
})
