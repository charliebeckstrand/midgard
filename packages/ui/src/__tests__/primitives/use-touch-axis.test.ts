import { renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { makePointerEvent, touchMoveCanceled } from '../helpers'

/**
 * The press rule of a surface that drags: a mouse acts at once, a finger or a pen waits for its
 * intent, a pan ends the press, and a tap acts at the point where it landed. The touch half, which
 * reads `touch-action` in a real browser, is in `browser/coarse/color-slider-swipe.test.tsx`.
 */
describe('useTouchAxis', () => {
	function setup(options: { disabled?: boolean; refuse?: boolean } = {}) {
		const node = document.createElement('div')

		vi.spyOn(node, 'setPointerCapture')

		const onStart = vi.fn(() => !options.refuse)

		const onMove = vi.fn()

		const onEnd = vi.fn()

		const { result, rerender, unmount } = renderHook(
			({ disabled }) =>
				useTouchAxis({
					orientation: 'horizontal',
					disabled,
					cursor: 'pointer',
					onStart,
					onMove,
					onEnd,
				}),
			{ initialProps: { disabled: options.disabled ?? false } },
		)

		const event = (overrides: Partial<ReactPointerEvent<HTMLElement>> = {}) =>
			makePointerEvent<HTMLElement>({ currentTarget: node, target: node, ...overrides })

		return { api: () => result.current, rerender, unmount, node, event, onStart, onMove, onEnd }
	}

	const touch = { pointerType: 'touch' } as const

	it('starts a mouse press at once, and follows its moves', () => {
		const { api, event, onStart, onMove, node } = setup()

		api().onPointerDown(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		expect(onStart).toHaveBeenCalledWith({ x: 10, y: 5 }, 'press')

		expect(node.setPointerCapture).toHaveBeenCalledWith(1)

		api().onPointerMove(event({ pointerType: 'mouse', clientX: 12, clientY: 5 }))

		expect(onMove).toHaveBeenCalledWith({ x: 12, y: 5 })
	})

	it('starts the drag of a finger where it landed, past the slop, and follows the same move', () => {
		const { api, event, onStart, onMove } = setup()

		api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

		api().onPointerMove(event({ ...touch, clientX: 15, clientY: 6 }))

		expect(onStart).not.toHaveBeenCalled()

		api().onPointerMove(event({ ...touch, clientX: 30, clientY: 8 }))

		expect(onStart).toHaveBeenCalledWith({ x: 10, y: 5 }, 'drag')

		expect(onMove).toHaveBeenCalledWith({ x: 30, y: 8 })
	})

	it('ends a pan with no action', () => {
		const { api, event, onStart, onMove, onEnd } = setup()

		api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

		api().onPointerMove(event({ ...touch, clientX: 12, clientY: 30 }))

		api().onPointerMove(event({ ...touch, clientX: 60, clientY: 30 }))

		api().onPointerUp(event({ ...touch, clientX: 60, clientY: 30 }))

		expect(onStart).not.toHaveBeenCalled()

		expect(onMove).not.toHaveBeenCalled()

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('acts on a tap at the point where it landed, not where it lifted', () => {
		const { api, event, onStart, onEnd } = setup()

		api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

		api().onPointerUp(event({ ...touch, clientX: 17, clientY: 6 }))

		expect(onStart).toHaveBeenCalledWith({ x: 10, y: 5 }, 'tap')

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('ends a press whose start the surface refuses', () => {
		const { api, event, onMove, onEnd } = setup({ refuse: true })

		api().onPointerDown(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		api().onPointerMove(event({ pointerType: 'mouse', clientX: 40, clientY: 5 }))

		expect(onMove).not.toHaveBeenCalled()

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('ends a press when the surface turns disabled during it', () => {
		const { api, rerender, event, onMove, onEnd } = setup()

		api().onPointerDown(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		rerender({ disabled: true })

		api().onPointerMove(event({ pointerType: 'mouse', clientX: 40, clientY: 5 }))

		expect(onMove).not.toHaveBeenCalled()

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('ends a press that runs when the surface leaves the page, and no press after it', () => {
		const { api, event, unmount, onEnd } = setup()

		api().onPointerDown(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		unmount()

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('ends nothing when a surface with no press leaves the page', () => {
		const { unmount, onEnd } = setup()

		unmount()

		expect(onEnd).not.toHaveBeenCalled()
	})

	it('keeps the press through the loss of the implicit capture of a child', () => {
		const { api, event, node, onEnd } = setup()

		const child = document.createElement('span')

		node.append(child)

		api().onPointerDown(event({ ...touch, target: child, clientX: 10, clientY: 5 }))

		api().onLostPointerCapture(event({ ...touch, target: child }))

		expect(onEnd).not.toHaveBeenCalled()

		api().onLostPointerCapture(event(touch))

		expect(onEnd).toHaveBeenCalledTimes(1)
	})

	it('holds the page still through its ref while a finger drags', () => {
		const { api, event, node } = setup()

		document.body.append(node)

		const release = api().ref(node)

		api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

		expect(touchMoveCanceled(node)).toBe(false)

		api().onPointerMove(event({ ...touch, clientX: 30, clientY: 8 }))

		expect(touchMoveCanceled(node)).toBe(true)

		release?.()

		node.remove()
	})
})
