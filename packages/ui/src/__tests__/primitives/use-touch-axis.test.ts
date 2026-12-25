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
	function setup(
		options: { disabled?: boolean; refuse?: boolean; coalesce?: boolean; clicks?: boolean } = {},
	) {
		const node = document.createElement('div')

		vi.spyOn(node, 'setPointerCapture')

		const onStart = vi.fn(() => !options.refuse)

		const onMove = vi.fn()

		const onCancel = vi.fn()

		const onEnd = vi.fn()

		const { result, rerender, unmount } = renderHook(
			({ disabled }) =>
				useTouchAxis({
					orientation: 'horizontal',
					disabled,
					cursor: 'pointer',
					coalesce: options.coalesce,
					clicks: options.clicks,
					onStart,
					onMove,
					onCancel,
					onEnd,
				}),
			{ initialProps: { disabled: options.disabled ?? false } },
		)

		const event = (overrides: Partial<ReactPointerEvent<HTMLElement>> = {}) =>
			makePointerEvent<HTMLElement>({ currentTarget: node, target: node, ...overrides })

		return {
			api: () => result.current,
			rerender,
			unmount,
			node,
			event,
			onStart,
			onMove,
			onCancel,
			onEnd,
		}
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

	it('waits for the slop of a mouse press on a surface that clicks, in each direction', () => {
		const { api, event, onStart, onMove } = setup({ clicks: true })

		const down = event({ pointerType: 'mouse', clientX: 10, clientY: 5 })

		api().onPointerDown(down)

		// The default focuses the surface, so a click still does.
		expect(down.preventDefault).not.toHaveBeenCalled()

		api().onPointerMove(event({ pointerType: 'mouse', clientX: 12, clientY: 5 }))

		expect(onStart).not.toHaveBeenCalled()

		api().onPointerMove(event({ pointerType: 'mouse', clientX: 10, clientY: 60 }))

		expect(onStart).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 5 }, 'drag')

		expect(onMove).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 60 })
	})

	it('reports a mouse press that does not move as a tap on a surface that clicks', () => {
		const { api, event, onStart } = setup({ clicks: true })

		api().onPointerDown(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		api().onPointerUp(event({ pointerType: 'mouse', clientX: 10, clientY: 5 }))

		expect(onStart).toHaveBeenCalledExactlyOnceWith({ x: 10, y: 5 }, 'tap')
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

	describe('cancel', () => {
		const mouse = { pointerType: 'mouse' } as const

		function pressEscape() {
			const press = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })

			window.dispatchEvent(press)

			return press
		}

		it('cancels a press that acts on Escape, and takes the key from the page', () => {
			const { api, event, onCancel, onEnd } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			const keydown = pressEscape()

			expect(keydown.defaultPrevented).toBe(true)

			expect(onCancel).toHaveBeenCalledTimes(1)

			expect(onEnd).toHaveBeenCalledTimes(1)

			expect(onCancel.mock.invocationCallOrder[0]).toBeLessThan(
				onEnd.mock.invocationCallOrder[0] ?? 0,
			)
		})

		it('lets Escape go after the press ends', () => {
			const { api, event, onCancel } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerUp(event({ ...mouse, clientX: 10, clientY: 5 }))

			expect(pressEscape().defaultPrevented).toBe(false)

			expect(onCancel).not.toHaveBeenCalled()
		})

		it('does not claim Escape for a finger that waits for its intent', () => {
			const { api, event, onEnd } = setup()

			api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

			expect(pressEscape().defaultPrevented).toBe(false)

			expect(onEnd).not.toHaveBeenCalled()
		})

		it('cancels a press that acts on a pointercancel, a context menu, and the loss of the capture', () => {
			const { api, event, node, onCancel, onEnd } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerCancel(event(mouse))

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			window.dispatchEvent(new MouseEvent('contextmenu'))

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onLostPointerCapture(event({ ...mouse, target: node }))

			expect(onCancel).toHaveBeenCalledTimes(3)

			expect(onEnd).toHaveBeenCalledTimes(3)
		})

		// A long press of a finger sends a context menu on Android, and so does a
		// press of the barrel button of a pen.
		it.for(['touch', 'pen'] as const)(
			'does not cancel the drag of a %s on a context menu',
			(pointerType) => {
				const { api, event, onCancel, onEnd } = setup()

				api().onPointerDown(event({ pointerType, clientX: 10, clientY: 5 }))

				api().onPointerMove(event({ pointerType, clientX: 40, clientY: 5 }))

				window.dispatchEvent(new MouseEvent('contextmenu'))

				expect(onCancel).not.toHaveBeenCalled()

				expect(pressEscape().defaultPrevented).toBe(true)

				expect(onEnd).toHaveBeenCalledOnce()
			},
		)

		// A finger that waits for its intent changed nothing, so the scroll that
		// the browser takes (a pointercancel) has nothing to put back.
		it('does not cancel a release, a tap, a pan, or a finger that waits', () => {
			const { api, event, onCancel, onEnd } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerUp(event(mouse))

			api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

			api().onPointerUp(event(touch))

			api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

			api().onPointerMove(event({ ...touch, clientX: 12, clientY: 40 }))

			api().onPointerDown(event({ ...touch, clientX: 10, clientY: 5 }))

			api().onPointerCancel(event(touch))

			expect(onCancel).not.toHaveBeenCalled()

			expect(onEnd).toHaveBeenCalledTimes(4)
		})

		it('cancels a press at once when the surface turns disabled', () => {
			const { api, rerender, event, onCancel, onEnd } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			rerender({ disabled: true })

			expect(onCancel).toHaveBeenCalledTimes(1)

			expect(onEnd).toHaveBeenCalledTimes(1)
		})

		it('cancels a press that acts when the surface leaves the page', () => {
			const { api, event, unmount, onCancel } = setup()

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			unmount()

			expect(onCancel).toHaveBeenCalledTimes(1)
		})
	})

	describe('coalesce', () => {
		const mouse = { pointerType: 'mouse' } as const

		it('gives onMove the last move of each frame', () => {
			vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })

			const { api, event, onMove } = setup({ coalesce: true })

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerMove(event({ ...mouse, clientX: 12, clientY: 5 }))

			api().onPointerMove(event({ ...mouse, clientX: 14, clientY: 5 }))

			expect(onMove).not.toHaveBeenCalled()

			vi.advanceTimersToNextFrame()

			expect(onMove).toHaveBeenCalledExactlyOnceWith({ x: 14, y: 5 })
		})

		it('gives the move that waits at the release, and drops it at a cancel', () => {
			vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })

			const { api, event, onMove } = setup({ coalesce: true })

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerMove(event({ ...mouse, clientX: 12, clientY: 5 }))

			api().onPointerUp(event({ ...mouse, clientX: 12, clientY: 5 }))

			expect(onMove).toHaveBeenCalledExactlyOnceWith({ x: 12, y: 5 })

			api().onPointerDown(event({ ...mouse, clientX: 10, clientY: 5 }))

			api().onPointerMove(event({ ...mouse, clientX: 30, clientY: 5 }))

			api().onPointerCancel(event(mouse))

			vi.advanceTimersToNextFrame()

			expect(onMove).toHaveBeenCalledTimes(1)
		})
	})
})
