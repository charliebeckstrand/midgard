import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { ExampleFrame } from '../../../docs/kit/example/example.tsx'
import type { ExampleMeta } from '../../../docs/plugin/examples.ts'
import { getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { frame, nextPaint } from '../../helpers/frames'

const META: ExampleMeta = {
	title: 'Basic',
	id: 'basic',
	files: ['basic.tsx'],
	code: () => new Promise(() => {}),
}

/** The width splitter, for a real swipe. */
const SPLITTER = '[data-slot="example-resize"]'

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

/**
 * Presses the middle of `target` with a touch, and keeps the finger down until
 * the case calls the `release` that it returns.
 */
async function hold(target: HTMLElement) {
	const box = target.getBoundingClientRect()

	const x = box.left + box.width / 2

	const y = box.top + box.height / 2

	target.dispatchEvent(touchPointer('pointerdown', x, y))

	await Promise.resolve()

	return { release: () => target.dispatchEvent(touchPointer('pointerup', x, y)) }
}

/** The padding of the instance box at its end, in pixels. */
function instancePadding(container: HTMLElement): number {
	const box = present(getSlot(container, 'example-instance').parentElement, 'the instance box')

	return Number.parseFloat(getComputedStyle(box).paddingInlineEnd)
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
 * The touch grips of a docs example frame. Each splitter takes a touch only on
 * its grip. A double tap on a grip puts the frame back at its default size, as
 * a double click does in `browser/example-resize-pointer.test.tsx`.
 * A touch screen does not make a `dblclick` from each double tap, so each case
 * sends the pointer events of the taps, and no `dblclick`.
 * A finger moves a few px before it lifts, so each tap drifts, and a tap shows
 * no size.
 */
describe('ExampleFrame resize pointer on a touch screen (real browser)', () => {
	it('takes a touch on the grip of the width splitter only', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize')

		const box = splitter.getBoundingClientRect()

		const x = box.left + box.width / 2

		const middle = box.top + box.height / 2

		expect(document.elementFromPoint(x, middle)).toBe(splitter)

		// The grip is 48px high, so a point 28px from its middle is on the border
		// next to it, where a swipe scrolls the page.
		expect(document.elementFromPoint(x, middle + 28)).not.toBe(splitter)

		// The splitter and its grip keep the vertical pan of the page.
		expect(getComputedStyle(splitter).touchAction).toBe('pan-y pinch-zoom')

		expect(getComputedStyle(splitter, '::before').touchAction).toBe('auto')
	})

	it('takes a touch on the grip of the height splitter only', async () => {
		const container = renderFrame(true)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize-height')

		const box = splitter.getBoundingClientRect()

		const center = box.left + box.width / 2

		const y = box.top + box.height / 2

		expect(document.elementFromPoint(center, y)).toBe(splitter)

		expect(document.elementFromPoint(center + 28, y)).not.toBe(splitter)

		// The splitter and its grip keep the horizontal pan of the page.
		expect(getComputedStyle(splitter).touchAction).toBe('pan-x pinch-zoom')

		expect(getComputedStyle(splitter, '::before').touchAction).toBe('auto')
	})

	it('takes a touch as far from the end border as the padding of the instance box, on each side', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize')

		const pad = instancePadding(container)

		expect(pad).toBeGreaterThan(12)

		const box = splitter.getBoundingClientRect()

		// The splitter centers on the end border.
		const border = box.left + box.width / 2

		const middle = box.top + box.height / 2

		expect(document.elementFromPoint(border - pad + 1, middle)).toBe(splitter)

		expect(document.elementFromPoint(border + pad - 1, middle)).toBe(splitter)

		expect(document.elementFromPoint(border - pad - 1, middle)).not.toBe(splitter)

		expect(document.elementFromPoint(border + pad + 1, middle)).not.toBe(splitter)
	})

	it('keeps the border of the frame at rest during a tap of the width grip', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize')

		const frameBox = present(splitter.previousElementSibling, 'the frame box')

		const rest = getComputedStyle(frameBox).borderTopColor

		// The press commits in its own event, so the style shows its result at
		// once. A wait for a frame could outlast the hold delay on a slow machine.
		const tap = await hold(splitter)

		expect(getComputedStyle(frameBox).borderTopColor).toBe(rest)

		tap.release()
	})

	it('shows the border of the frame as active once a touch holds the width grip, until the release', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize')

		const frameBox = present(splitter.previousElementSibling, 'the frame box')

		const rest = getComputedStyle(frameBox).borderTopColor

		const held = await hold(splitter)

		await waitFor(() => expect(getComputedStyle(frameBox).borderTopColor).not.toBe(rest))

		held.release()

		await nextPaint()

		expect(getComputedStyle(frameBox).borderTopColor).toBe(rest)
	})

	it('keeps the bottom border at rest during a tap of the height grip', async () => {
		const container = renderFrame(true)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize-height')

		const line = present(splitter.nextElementSibling, 'the bottom border line')

		const rest = getComputedStyle(line).backgroundColor

		const tap = await hold(splitter)

		expect(getComputedStyle(line).backgroundColor).toBe(rest)

		tap.release()
	})

	it('shows the bottom border as active once a touch holds the height grip, until the release', async () => {
		const container = renderFrame(true)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize-height')

		const line = present(splitter.nextElementSibling, 'the bottom border line')

		const rest = getComputedStyle(line).backgroundColor

		const held = await hold(splitter)

		await waitFor(() => expect(getComputedStyle(line).backgroundColor).not.toBe(rest))

		expect(getComputedStyle(line).display).not.toBe('none')

		held.release()

		await nextPaint()

		expect(getComputedStyle(line).backgroundColor).toBe(rest)
	})

	it('focuses the width splitter on a touch drag, so the arrow keys resize the frame after it', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const splitter = getSlot(container, 'example-resize')

		// A touch drag makes no click, so the focus comes from the press.
		await touch(splitter, -50)

		expect(document.activeElement).toBe(splitter)

		expect(splitter.matches(':focus-visible')).toBe(false)
	})

	it('puts the frame back at its default width on a double tap of the grip', async () => {
		const container = renderFrame(false)

		await nextPaint()

		const frame = present(getSlot(container, 'example-resize').parentElement, 'the example frame')

		const splitter = getSlot(container, 'example-resize')

		const start = frame.getBoundingClientRect().width

		await touch(splitter, -100)

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBeLessThan(start - 50)

		const readouts = watchReadouts(container)

		await touch(splitter, 3)

		await touch(splitter, 3)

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

		const splitter = getSlot(container, 'example-resize-height')

		const start = area.getBoundingClientRect().height

		await touch(splitter, 0, -100)

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBeLessThan(start - 50)

		await touch(splitter, 0, 3)

		await touch(splitter, 0, 3)

		await nextPaint()

		expect(area.getBoundingClientRect().height).toBe(start)
	})

	// The splitter keeps the pan along its border (`hannou.drag`), from its grip too, so a real
	// swipe along the border scrolls the page, and a swipe across it resizes the frame.
	it('scrolls the page on a vertical swipe that starts on the width grip, and resizes on a sideways one', async () => {
		const { container } = renderUI(
			<div data-testid="scroller" style={{ height: 240, overflowY: 'auto' }}>
				<div style={{ width: 360, paddingBottom: 1200 }}>
					<ExampleFrame meta={META} viewport={false}>
						<span>Instance</span>
					</ExampleFrame>
				</div>
			</div>,
		)

		await nextPaint()

		const scroller = screen.getByTestId('scroller')

		const frame = present(getSlot(container, 'example-resize').previousElementSibling, 'the frame')

		const start = frame.getBoundingClientRect().width

		await commands.swipeTouch(SPLITTER, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: 0.4 },
			{ x: 0.5, y: 0.2 },
			{ x: 0.5, y: 0 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(frame.getBoundingClientRect().width).toBe(start)

		scroller.scrollTop = 0

		await nextPaint()

		await commands.swipeTouch(SPLITTER, { x: 0.5, y: 0.5 }, [
			{ x: -1, y: 0.5 },
			{ x: -3, y: 0.5 },
		])

		await nextPaint()

		expect(frame.getBoundingClientRect().width).toBeLessThan(start - 40)
	})
})
