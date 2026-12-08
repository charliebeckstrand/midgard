import { act, renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useSignaturePadDrawing } from '../../components/signature-pad/use-signature-pad-drawing'
import { makeCanvasContext, makePointerEvent } from '../helpers'

type Setup = {
	disabled?: boolean
	readOnly?: boolean
	empty?: boolean
	contextNull?: boolean
	canvasNull?: boolean
}

function setup({
	disabled = false,
	readOnly = false,
	empty = true,
	contextNull = false,
	canvasNull = false,
}: Setup = {}) {
	const context = makeCanvasContext()

	const canvas = canvasNull ? null : document.createElement('canvas')

	if (canvas) {
		canvas.getContext = (() => (contextNull ? null : context)) as HTMLCanvasElement['getContext']

		canvas.toDataURL = () => 'data:,strokes'

		canvas.getBoundingClientRect = () => DOMRect.fromRect({ width: 100, height: 100 })
	}

	const setEmpty = vi.fn()

	const setCurrent = vi.fn()

	const onDrawStart = vi.fn()

	const { result, rerender } = renderHook(
		(props: { readOnly: boolean }) => {
			const canvasRef = useRef<HTMLCanvasElement | null>(canvas)

			return useSignaturePadDrawing({
				canvasRef,
				disabled,
				readOnly: props.readOnly,
				strokeColor: '#000',
				strokeWidth: 2,
				empty,
				setEmpty,
				setCurrent,
				onDrawStart,
			})
		},
		{ initialProps: { readOnly } },
	)

	return { result, rerender, context, canvas, setEmpty, setCurrent, onDrawStart }
}

function pointerEvent(
	overrides: Partial<ReactPointerEvent<HTMLElement>> = {},
): ReactPointerEvent<HTMLElement> {
	const target = document.createElement('div')

	vi.spyOn(target, 'setPointerCapture')

	return makePointerEvent({
		clientX: 10,
		clientY: 10,
		button: 0,
		pointerId: 1,
		pointerType: 'mouse',
		currentTarget: target,
		...overrides,
	})
}

describe('useSignaturePadDrawing', () => {
	// Each guard of the press returns before the stroke starts, so
	// none of them owes a report. A pad that draws nothing says nothing.
	it.each<[string, Setup, Partial<ReactPointerEvent<HTMLElement>>]>([
		['when disabled', { disabled: true }, {}],
		['when read-only', { readOnly: true }, {}],
		['for a non-primary mouse button', {}, { button: 2 }],
		['for a macOS Ctrl-click', {}, { ctrlKey: true }],
		['for a second finger', {}, { pointerType: 'touch', isPrimary: false }],
		['when the canvas is absent', { canvasNull: true }, {}],
		['when the canvas has no 2D context', { contextNull: true }, {}],
	])('does nothing and says nothing on pointerdown %s', (_name, options, overrides) => {
		const { result, context, onDrawStart } = setup(options)

		act(() => {
			result.current.onPointerDown(pointerEvent(overrides))
		})

		expect(context.beginPath).not.toHaveBeenCalled()

		expect(onDrawStart).not.toHaveBeenCalled()
	})

	it('starts a stroke with a dot on pointerdown', () => {
		const { result, context } = setup()

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 5, clientY: 5 }))
		})

		expect(context.beginPath).toHaveBeenCalled()

		expect(context.moveTo).toHaveBeenCalledWith(5, 5)

		expect(context.arc).toHaveBeenCalled()

		expect(context.fill).toHaveBeenCalled()
	})

	it('flips empty on a tap (pointerdown with no move)', () => {
		// A tap (pointerdown with no move) flips `empty` to false.
		const { result, setEmpty } = setup({ empty: true })

		act(() => {
			result.current.onPointerDown(pointerEvent())
		})

		expect(setEmpty).toHaveBeenCalledWith(false)
	})

	it('does not flip empty on pointerdown when the pad is already non-empty', () => {
		const { result, setEmpty } = setup({ empty: false })

		act(() => {
			result.current.onPointerDown(pointerEvent())
		})

		expect(setEmpty).not.toHaveBeenCalled()
	})

	it('captures the pointer on the target', () => {
		const { result } = setup()

		const event = pointerEvent()

		act(() => {
			result.current.onPointerDown(event)
		})

		expect(event.currentTarget.setPointerCapture).toHaveBeenCalledWith(1)
	})

	it('does nothing on pointermove when no stroke is in progress', () => {
		const { result, context } = setup()

		act(() => {
			result.current.onPointerMove(pointerEvent())
		})

		expect(context.lineTo).not.toHaveBeenCalled()
	})

	it('extends a stroke on pointermove after pointerdown', () => {
		const { result, context, setEmpty } = setup({ empty: true })

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
		})

		act(() => {
			result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 30 }))
		})

		expect(context.lineTo).toHaveBeenCalledWith(20, 30)

		expect(context.stroke).toHaveBeenCalled()

		expect(setEmpty).toHaveBeenCalledWith(false)
	})

	it('does not flip empty when pointermove fires on an already-non-empty pad', () => {
		const { result, setEmpty } = setup({ empty: false })

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
		})

		act(() => {
			result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }))
		})

		expect(setEmpty).not.toHaveBeenCalled()
	})

	it('commits the canvas snapshot via setCurrent at the release', () => {
		const { result, setCurrent } = setup()

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
		})

		act(() => {
			result.current.onPointerUp(pointerEvent())
		})

		expect(setCurrent).toHaveBeenCalledExactlyOnceWith('data:,strokes')
	})

	it('commits nothing at a release with no stroke', () => {
		const { result, setCurrent } = setup()

		act(() => {
			result.current.onPointerUp(pointerEvent())
		})

		expect(setCurrent).not.toHaveBeenCalled()
	})

	it('commits nothing for a press that the pad refuses', () => {
		const { result, setCurrent } = setup({ contextNull: true })

		act(() => {
			result.current.onPointerDown(pointerEvent())
		})

		act(() => {
			result.current.onPointerUp(pointerEvent())
		})

		expect(setCurrent).not.toHaveBeenCalled()
	})

	// The ink of a canceled stroke is already on the canvas, so the cancel
	// commits it, and the value holds what the pad shows.
	it('commits the stroke when Escape cancels it', () => {
		const { result, setCurrent } = setup()

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
		})

		act(() => {
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
		})

		expect(setCurrent).toHaveBeenCalledExactlyOnceWith('data:,strokes')

		act(() => {
			result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 30 }))
		})

		expect(setCurrent).toHaveBeenCalledOnce()
	})

	it('commits the stroke when the pad turns read-only during it', () => {
		const { result, rerender, setCurrent } = setup()

		act(() => {
			result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
		})

		rerender({ readOnly: true })

		expect(setCurrent).toHaveBeenCalledExactlyOnceWith('data:,strokes')
	})

	// A second finger or a resting palm moves over the pad while the first
	// pointer draws. Only the pointer that started the stroke extends or ends it.
	describe('a second pointer during a stroke', () => {
		const second = { pointerId: 2, pointerType: 'touch', isPrimary: false } as const

		it('draws no line to the second pointer', () => {
			const { result, context } = setup()

			act(() => {
				result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
			})

			act(() => {
				result.current.onPointerMove(pointerEvent({ ...second, clientX: 80, clientY: 80 }))
			})

			expect(context.lineTo).not.toHaveBeenCalled()

			act(() => {
				result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 30 }))
			})

			expect(context.moveTo).toHaveBeenLastCalledWith(0, 0)

			expect(context.lineTo).toHaveBeenCalledWith(20, 30)
		})

		it('keeps the stroke when a primary pointer of another type presses', () => {
			const { result, context, setCurrent, onDrawStart } = setup()

			const palm = { pointerId: 3, pointerType: 'touch', isPrimary: true } as const

			act(() => {
				result.current.onPointerDown(pointerEvent({ pointerType: 'pen', clientX: 0, clientY: 0 }))
			})

			act(() => {
				result.current.onPointerDown(pointerEvent({ ...palm, clientX: 80, clientY: 80 }))
			})

			expect(context.arc).toHaveBeenCalledTimes(1)

			expect(onDrawStart).toHaveBeenCalledTimes(1)

			act(() => {
				result.current.onPointerMove(pointerEvent({ pointerType: 'pen', clientX: 20, clientY: 30 }))
			})

			expect(context.moveTo).toHaveBeenLastCalledWith(0, 0)

			expect(context.lineTo).toHaveBeenCalledWith(20, 30)

			act(() => {
				result.current.onPointerUp(pointerEvent(palm))
			})

			expect(setCurrent).not.toHaveBeenCalled()

			act(() => {
				result.current.onPointerUp(pointerEvent({ pointerType: 'pen' }))
			})

			expect(setCurrent).toHaveBeenCalledOnce()
		})

		it('does not end the stroke when the second pointer lifts', () => {
			const { result, setCurrent } = setup()

			act(() => {
				result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }))
			})

			act(() => {
				result.current.onPointerUp(pointerEvent(second))
			})

			expect(setCurrent).not.toHaveBeenCalled()

			act(() => {
				result.current.onPointerUp(pointerEvent())
			})

			expect(setCurrent).toHaveBeenCalledWith('data:,strokes')
		})
	})

	describe('onDrawStart', () => {
		it('reports the start of a stroke once the pad takes the press', () => {
			const { result, onDrawStart } = setup()

			act(() => {
				result.current.onPointerDown(pointerEvent())
			})

			expect(onDrawStart).toHaveBeenCalledOnce()
		})

		it('reports once for each stroke, not once for each move', () => {
			const { result, onDrawStart } = setup()

			act(() => {
				result.current.onPointerDown(pointerEvent())
			})

			act(() => {
				result.current.onPointerMove(pointerEvent({ clientX: 20 }))
			})

			act(() => {
				result.current.onPointerMove(pointerEvent({ clientX: 30 }))
			})

			expect(onDrawStart).toHaveBeenCalledOnce()

			act(() => {
				result.current.onPointerUp(pointerEvent())
			})

			act(() => {
				result.current.onPointerDown(pointerEvent())
			})

			expect(onDrawStart).toHaveBeenCalledTimes(2)
		})
	})
})
