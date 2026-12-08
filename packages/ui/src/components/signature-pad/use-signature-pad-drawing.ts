'use client'

import type { Dispatch, RefObject, SetStateAction } from 'react'
import { useRef } from 'react'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { getCanvasPoint, resolveStrokeColor } from './signature-pad-utilities'

type SignatureDrawingOptions = {
	canvasRef: RefObject<HTMLCanvasElement | null>
	disabled?: boolean
	readOnly?: boolean
	strokeColor: string | undefined
	strokeWidth: number
	empty: boolean
	setEmpty: Dispatch<SetStateAction<boolean>>
	/** Emits the snapshot of a stroke that ends. The state hook records it as shown first. */
	setCurrent: (value: string) => void
	onDrawStart?: () => void
	/** Runs after each mark that a stroke paints. */
	onInk?: () => void
}

/**
 * Pointer-driven drawing on the signature canvas: strokes between successive
 * points, a dot on a bare tap, and a commit that snapshots to a data URL.
 *
 * @internal
 * @param options - The `canvasRef`, stroke styling, the `disabled`/`readOnly`
 * flags, the `empty`/`setEmpty`/`setCurrent` state hooks, the
 * `onDrawStart` report, and the `onInk` report of each mark.
 * @returns The press of the `<canvas>` ({@link useTouchAxis}).
 * @remarks
 * The press of the pad is {@link useTouchAxis} along both axes, so a press
 * draws at once. Only a primary press draws. A secondary button, a macOS
 * Ctrl-click, a second finger, and a resting palm draw nothing, and do not end
 * the stroke. The capture of the pointer continues a stroke past the canvas
 * edge.
 *
 * Each end of a stroke commits it: a release, and also a cancel, such as
 * Escape or the context menu of a mouse. The ink of a canceled stroke is already on the
 * canvas. A pad that turns disabled or leaves the page also ends its stroke.
 * The commit gives the snapshot to `setCurrent`, which the state hook
 * records as shown, so its value-sync effect skips a repaint of a value it
 * just drew. The end of a press that drew no stroke commits nothing.
 */
export function useSignaturePadDrawing({
	canvasRef,
	disabled,
	readOnly,
	strokeColor,
	strokeWidth,
	empty,
	setEmpty,
	setCurrent,
	onDrawStart,
	onInk,
}: SignatureDrawingOptions) {
	// The last point of the stroke that runs, or `null` when no stroke runs.
	const lastPointRef = useRef<{ x: number; y: number } | null>(null)

	const startStroke = (point: AxisPoint) => {
		const at = getCanvasPoint(canvasRef.current, point)

		// Acquire the context before the stroke starts: on a context-less pad the
		// press must draw nothing and start no stroke, or the commit would
		// toDataURL an unpainted canvas and emit a value while `empty` stays true
		// (placeholder over a "signed" pad, clear button hidden).
		const context = canvasRef.current?.getContext('2d')

		if (!at || !context) return false

		// The stroke is now established: every guard above passed, and the end of
		// the press owes a value. The report rides this line, so a pad that draws
		// nothing stays silent.
		onDrawStart?.()

		lastPointRef.current = at

		context.beginPath()

		context.moveTo(at.x, at.y)

		// Draws a dot; a bare tap leaves a mark.
		context.arc(at.x, at.y, strokeWidth / 2, 0, Math.PI * 2)

		context.fillStyle = resolveStrokeColor(canvasRef.current, strokeColor)

		context.fill()

		onInk?.()

		// A tap (pointerdown→up with no move) draws this dot; flipping `empty`
		// here (not only in the move handler) keeps the placeholder hidden and
		// the dot preserved on resize.
		if (empty) setEmpty(false)

		return true
	}

	const extendStroke = (point: AxisPoint) => {
		const at = getCanvasPoint(canvasRef.current, point)

		const context = canvasRef.current?.getContext('2d')

		const last = lastPointRef.current

		if (!at || !context || !last) return

		context.beginPath()

		context.moveTo(last.x, last.y)
		context.lineTo(at.x, at.y)

		context.stroke()

		onInk?.()

		lastPointRef.current = at

		if (empty) setEmpty(false)
	}

	const commitStroke = () => {
		if (lastPointRef.current === null) return

		lastPointRef.current = null

		const canvas = canvasRef.current

		if (canvas) setCurrent(canvas.toDataURL())
	}

	return useTouchAxis({
		disabled: disabled === true || readOnly === true,
		cursor: 'crosshair',
		onStart: startStroke,
		onMove: extendStroke,
		onEnd: commitStroke,
	})
}
