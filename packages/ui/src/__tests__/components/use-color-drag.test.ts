import { renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { DragPosition } from '../../components/color/use-color-drag'
import { useColorDrag } from '../../components/color/use-color-drag'
import { makePointerEvent } from '../helpers'

/**
 * A single node standing in for the tracked element: it owns the bounding rect
 * the hook samples and the pointer-capture surface it drives, so `ref.current`
 * and `event.currentTarget` are the same DOM node, as in the real components.
 */
function makeNode() {
	const node = document.createElement('div')

	node.getBoundingClientRect = () => DOMRect.fromRect({ width: 200, height: 100 })

	node.focus = vi.fn()

	// A spy over the setup's capture stub, so `hasPointerCapture` still answers
	// what the drag took and released.
	vi.spyOn(node, 'setPointerCapture')

	return node
}

function makeEvent(node: HTMLElement, overrides: Partial<ReactPointerEvent<HTMLElement>> = {}) {
	return makePointerEvent<HTMLElement>({ currentTarget: node, target: node, ...overrides })
}

function setup(disabled = false) {
	const node = makeNode()

	const onPosition = vi.fn<(position: DragPosition) => void>()

	const { result } = renderHook(() =>
		useColorDrag({ current: node }, onPosition, disabled, 'crosshair'),
	)

	return { api: result.current, node, onPosition }
}

describe('useColorDrag', () => {
	// x and y differ, so an axis that reads the other axis fails.
	it('captures the pointer, focuses the node, and reports the press position', () => {
		const { api, node, onPosition } = setup()

		api.onPointerDown(makeEvent(node, { clientX: 50, clientY: 75 }))

		expect(node.focus).toHaveBeenCalled()

		expect(node.setPointerCapture).toHaveBeenCalledWith(1)

		expect(onPosition).toHaveBeenCalledWith({ x: 0.25, y: 0.75 })
	})

	// A focus that scrolls the node into view moves its rect below the pointer.
	// The press must report the point below the pointer, so the focus must not scroll.
	it('focuses without a scroll, so the press reports the point below the pointer', () => {
		const { api, node, onPosition } = setup()

		let top = 0

		node.getBoundingClientRect = () => DOMRect.fromRect({ y: top, width: 200, height: 100 })

		// As in a browser, a focus without `preventScroll` scrolls the page by 40 px.
		node.focus = vi.fn((options?: FocusOptions) => {
			if (!options?.preventScroll) top -= 40
		})

		api.onPointerDown(makeEvent(node, { clientX: 100, clientY: 50 }))

		expect(node.focus).toHaveBeenCalled()

		expect(onPosition).toHaveBeenCalledWith({ x: 0.5, y: 0.5 })
	})

	it('ignores moves before a press and tracks them after', () => {
		const { api, node, onPosition } = setup()

		api.onPointerMove(makeEvent(node, { clientX: 50, clientY: 25 }))

		expect(onPosition).not.toHaveBeenCalled()

		api.onPointerDown(makeEvent(node, { clientX: 0, clientY: 0 }))

		onPosition.mockClear()

		api.onPointerMove(makeEvent(node, { clientX: 50, clientY: 25 }))

		expect(onPosition).toHaveBeenCalledWith({ x: 0.25, y: 0.25 })
	})

	it('is a no-op when disabled', () => {
		const { api, node, onPosition } = setup(true)

		const event = makeEvent(node, { clientX: 100, clientY: 50 })

		api.onPointerDown(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(node.setPointerCapture).not.toHaveBeenCalled()

		expect(onPosition).not.toHaveBeenCalled()
	})

	// A disabled `<fieldset>` disables only its native controls. The node is a
	// `<div>`, so the hook reads the fieldset itself when the press occurs.
	it('is a no-op under a disabled ancestor fieldset', () => {
		const { api, node, onPosition } = setup()

		const fieldset = document.createElement('fieldset')

		fieldset.disabled = true

		fieldset.append(node)

		const event = makeEvent(node, { clientX: 100, clientY: 50 })

		api.onPointerDown(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(node.setPointerCapture).not.toHaveBeenCalled()

		expect(onPosition).not.toHaveBeenCalled()
	})

	// The first legend of a disabled fieldset stays enabled, as with a native
	// control in it.
	it('drags in the first legend of a disabled fieldset', () => {
		const { api, node, onPosition } = setup()

		const fieldset = document.createElement('fieldset')

		const legend = document.createElement('legend')

		fieldset.disabled = true

		legend.append(node)

		fieldset.append(legend)

		api.onPointerDown(makeEvent(node, { clientX: 100, clientY: 50 }))

		expect(onPosition).toHaveBeenCalledWith({ x: 0.5, y: 0.5 })
	})

	it.each([
		['a secondary button', { button: 2 }],
		['a macOS Ctrl-click', { ctrlKey: true }],
		['a pointer that is not primary', { isPrimary: false }],
	])('ignores %s', (_name, init) => {
		const { api, node, onPosition } = setup()

		api.onPointerDown(makeEvent(node, { clientX: 100, clientY: 50, ...init }))

		expect(node.setPointerCapture).not.toHaveBeenCalled()

		expect(onPosition).not.toHaveBeenCalled()
	})

	// Capture can end without a pointerup reaching the node (a browser-claimed
	// gesture, the node being torn out); the lost-capture handler ends the drag
	// so the handle stops tracking the pointer.
	it.each<[string, (api: ReturnType<typeof setup>['api'], node: HTMLElement) => void]>([
		['onPointerUp', (api, node) => api.onPointerUp(makeEvent(node))],
		['onPointerCancel', (api, node) => api.onPointerCancel(makeEvent(node))],
		['onLostPointerCapture', (api, node) => api.onLostPointerCapture(makeEvent(node))],
	])('%s ends the drag so later moves are ignored', (_name, end) => {
		const { api, node, onPosition } = setup()

		api.onPointerDown(makeEvent(node, { clientX: 0, clientY: 0 }))

		end(api, node)

		onPosition.mockClear()

		api.onPointerMove(makeEvent(node, { clientX: 100, clientY: 50 }))

		expect(onPosition).not.toHaveBeenCalled()
	})

	// Each pointer type has its own primary pointer, so a palm is primary while a
	// pen drags. It moves nothing, and its release leaves the drag alone.
	it('keeps the drag on the pointer that started it when a palm presses', () => {
		const { api, node, onPosition } = setup()

		const palm = { pointerId: 2, pointerType: 'touch', isPrimary: true } as const

		api.onPointerDown(makeEvent(node, { clientX: 0, clientY: 0, pointerType: 'pen' }))

		onPosition.mockClear()

		api.onPointerDown(makeEvent(node, { ...palm, clientX: 100, clientY: 50 }))

		api.onPointerMove(makeEvent(node, { ...palm, clientX: 100, clientY: 50 }))

		api.onPointerUp(makeEvent(node, palm))

		expect(onPosition).not.toHaveBeenCalled()

		api.onPointerMove(makeEvent(node, { clientX: 100, clientY: 50, pointerType: 'pen' }))

		expect(onPosition).toHaveBeenCalledTimes(1)
	})
})

/**
 * A track that drags along one axis (`axis`). A finger or a pen waits for the
 * intent of its press, so a swipe along the other axis is the scroll of the page.
 * The touch half, which reads `touch-action` in a real browser, is in
 * `browser/coarse/color-slider-swipe.test.tsx`.
 */
describe('useColorDrag on a one-axis track', () => {
	function setupTrack() {
		const node = makeNode()

		const onPosition = vi.fn<(position: DragPosition) => void>()

		const { result } = renderHook(() =>
			useColorDrag({ current: node }, onPosition, false, 'pointer', 'horizontal'),
		)

		return { api: result.current, node, onPosition }
	}

	const touch = { pointerType: 'touch' } as const

	it('waits for the intent of a touch press before it drags', () => {
		const { api, node, onPosition } = setupTrack()

		const down = makeEvent(node, { ...touch, clientX: 20, clientY: 50 })

		api.onPointerDown(down)

		// Inside the slop of a tap: no intent yet.
		api.onPointerMove(makeEvent(node, { ...touch, clientX: 26, clientY: 52 }))

		expect(node.focus).not.toHaveBeenCalled()

		expect(onPosition).not.toHaveBeenCalled()

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 60, clientY: 54 }))

		expect(node.focus).toHaveBeenCalled()

		// The drag starts where the press landed, and the same move follows.
		expect(onPosition).toHaveBeenNthCalledWith(1, { x: 0.1, y: 0.5 })

		expect(onPosition).toHaveBeenLastCalledWith({ x: 0.3, y: 0.54 })

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 100, clientY: 90 }))

		expect(onPosition).toHaveBeenLastCalledWith({ x: 0.5, y: 0.9 })
	})

	it('sets nothing on a swipe along the other axis, and ignores the rest of it', () => {
		const { api, node, onPosition } = setupTrack()

		api.onPointerDown(makeEvent(node, { ...touch, clientX: 20, clientY: 50 }))

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 24, clientY: 70 }))

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 120, clientY: 72 }))

		api.onPointerUp(makeEvent(node, { ...touch, clientX: 120, clientY: 72 }))

		expect(node.focus).not.toHaveBeenCalled()

		expect(onPosition).not.toHaveBeenCalled()
	})

	it('focuses at the release of a tap, and sets the position where the press landed', () => {
		const { api, node, onPosition } = setupTrack()

		api.onPointerDown(makeEvent(node, { ...touch, clientX: 50, clientY: 50 }))

		api.onPointerUp(makeEvent(node, { ...touch, clientX: 54, clientY: 50 }))

		expect(node.focus).toHaveBeenCalled()

		// The touch is the aim, so the drift of the lift moves nothing.
		expect(onPosition).toHaveBeenCalledWith({ x: 0.25, y: 0.5 })

		onPosition.mockClear()

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 150, clientY: 50 }))

		expect(onPosition).not.toHaveBeenCalled()
	})

	// A pen has no implicit capture, so a press that waits and leaves the thin
	// track would give its release to another element.
	it('captures a press that waits, so its release reaches the track', () => {
		const { api, node } = setupTrack()

		api.onPointerDown(makeEvent(node, { pointerType: 'pen', clientX: 50, clientY: 50 }))

		expect(node.setPointerCapture).toHaveBeenCalledWith(1)
	})

	it('sets nothing when the browser cancels a press that waits', () => {
		const { api, node, onPosition } = setupTrack()

		api.onPointerDown(makeEvent(node, { ...touch, clientX: 50, clientY: 50 }))

		api.onPointerCancel(makeEvent(node, touch))

		api.onPointerMove(makeEvent(node, { ...touch, clientX: 150, clientY: 50 }))

		expect(onPosition).not.toHaveBeenCalled()
	})

	it('drags a mouse press at once', () => {
		const { api, node, onPosition } = setupTrack()

		const down = makeEvent(node, { pointerType: 'mouse', clientX: 50, clientY: 50 })

		api.onPointerDown(down)

		expect(down.preventDefault).toHaveBeenCalled()

		expect(node.setPointerCapture).toHaveBeenCalledWith(1)

		expect(onPosition).toHaveBeenCalledWith({ x: 0.25, y: 0.5 })
	})
})
