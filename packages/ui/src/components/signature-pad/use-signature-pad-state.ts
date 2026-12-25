'use client'

import type { Ref } from 'react'
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { drawSnapshot } from './signature-pad-utilities'
import { useSignaturePadCanvasSizing } from './use-signature-pad-canvas-sizing'
import { useSignaturePadDrawing } from './use-signature-pad-drawing'

/**
 * Imperative handle exposed via `ref`. It can clear the pad, or read its current
 * image as a data URL (passing through the canvas `type`/`quality`). It can also
 * test whether any stroke has been drawn.
 *
 * @see {@link SignaturePadProps}
 */
export type SignaturePadHandle = {
	/** Erase the pad, reset to empty, and emit `null`. */
	clear: () => void
	/** Current image as a data URL, or `null` before the canvas mounts. Forwards `type`/`quality` to the canvas. */
	toDataURL: (type?: string, quality?: number) => string | null
	/** Whether no stroke has been drawn. */
	isEmpty: () => boolean
}

export type SignaturePadStateOptions = {
	name?: string
	value?: string | null
	defaultValue?: string | null
	onValueChange?: (value: string | null) => void
	disabled?: boolean
	readOnly?: boolean
	/** The `invalid` prop of the pad. It sets the validation state on or off. */
	invalid?: boolean
	strokeColor: string | undefined
	strokeWidth: number
	onDrawStart?: () => void
	ref?: Ref<SignaturePadHandle>
}

/**
 * Core state for {@link SignaturePad}: binds the data-URL value to a Form field,
 * and tracks emptiness. It drives the canvas through the sizing and drawing
 * hooks, and exposes the imperative {@link SignaturePadHandle}.
 *
 * @internal
 * @param options - Controlled-triad value, `name` binding, stroke styling, the
 * `disabled`/`readOnly` flags, the `onDrawStart` report, and the forwarded
 * `ref`.
 * @returns The `containerRef`/`canvasRef`, the `empty` flag, the resolved
 * Control cascade (`disabled`, `readOnly`, `describedBy`, `validation`), the
 * `press` of the canvas, and the `clear` handler.
 * @remarks
 * A stroke end and `clear` both mark the bound field touched: the pad's
 * analogue of blur. A press that draws no stroke does not mark it. A
 * controlled `current` change that differs from the shown value repaints from the snapshot via an effect.
 * External resets therefore stay in sync without re-emitting. A stroke that a
 * controlled owner does not take is wiped, so the pad shows the owner's value.
 * A new value or a clear cancels the paint of a value that is still in decode,
 * so the old value does not paint after it.
 */
export function useSignaturePadState({
	name: nameProp,
	value,
	defaultValue,
	onValueChange,
	disabled,
	readOnly,
	invalid,
	strokeColor,
	strokeWidth,
	onDrawStart,
	ref,
}: SignaturePadStateOptions) {
	const name = useControlName(nameProp)

	// Binds the data-URL value to an enclosing Form field by `name`. Keeps the
	// `string | null` shape (§7.3): the cascade coerces a missing store value to
	// `null`, and onValueChange never emits `undefined`.
	const {
		value: currentValue,
		setValue: setCurrent,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<string | null>(name, {
		value,
		defaultValue: defaultValue ?? null,
		onValueChange: onValueChange ? (next) => onValueChange(next ?? null) : undefined,
	})

	// The Control cascade: an explicit prop wins over the enclosing Control, and
	// the field error merges with an ambient error severity.
	const control = useControlProps({
		disabled,
		readOnly,
		invalid: boundInvalid,
		explicitInvalid: invalid,
	})

	const scope = useControlScope(name, control.id)

	const current = currentValue ?? null

	const canvasRef = useRef<HTMLCanvasElement>(null)

	const containerRef = useRef<HTMLDivElement>(null)

	// The value that the pad shows: the last stroke it emitted, or the value it
	// painted. It is state, so a stroke that a controlled owner refuses still
	// runs the sync effect, and the effect wipes the stroke.
	const [shown, setShown] = useState<string | null>(null)

	// The value that the canvas holds: the last stroke that the pad emitted, or
	// the value that the canvas painted once its image decoded.
	const [painted, setPainted] = useState<string | null>(null)

	const [empty, setEmpty] = useState(current == null)

	const { forgetDrawing, whenSized } = useSignaturePadCanvasSizing({
		containerRef,
		canvasRef,
		empty,
		strokeColor,
		strokeWidth,
	})

	// Cancels the draw of a value that is still in decode. A later value, a
	// stroke, or a clear calls it, so that the old value does not paint after it.
	const cancelDraw = useRef<(() => void) | null>(null)

	const cancelPendingDraw = useCallback(() => {
		cancelDraw.current?.()

		cancelDraw.current = null
	}, [])

	useEffect(() => {
		if (current === shown) return

		const canvas = canvasRef.current

		if (!canvas) return

		const context = canvas.getContext('2d')

		if (!context) return

		cancelPendingDraw()

		context.clearRect(0, 0, canvas.width, canvas.height)

		forgetDrawing()

		setPainted(null)

		if (!current) {
			setEmpty(true)

			setShown(null)

			return
		}

		let cancelSnapshot = () => {}

		// A hidden pad paints the value when it shows. Until then the value image
		// shows it.
		const cancelWait = whenSized(() => {
			cancelSnapshot = drawSnapshot(canvas, current, () => {
				forgetDrawing()

				setPainted(current)
			})
		})

		cancelDraw.current = () => {
			cancelWait()

			cancelSnapshot()
		}

		setEmpty(false)

		setShown(current)
	}, [current, shown, forgetDrawing, whenSized, cancelPendingDraw])

	// A stroke end records its snapshot as shown before it emits. The sync
	// effect then skips a value that the pad drew, and wipes a value that the
	// owner did not take. A stroke end or a clear is the field's "blur": the
	// user has acted on the pad, so mark the bound Form field touched (no-op
	// outside a Form). A press that draws no stroke emits nothing.
	const emit = useCallback(
		(next: string | null) => {
			cancelPendingDraw()

			setShown(next)

			setPainted(next)

			setCurrent(next)

			setTouched()
		},
		[cancelPendingDraw, setCurrent, setTouched],
	)

	const press = useSignaturePadDrawing({
		canvasRef,
		disabled: control.disabled,
		readOnly: control.readOnly,
		strokeColor,
		strokeWidth,
		empty,
		setEmpty,
		setCurrent: emit,
		onDrawStart,
		onInk: forgetDrawing,
	})

	// `emit` drops a decode that is still pending.
	const clear = useCallback(() => {
		const canvas = canvasRef.current

		if (canvas) {
			const context = canvas.getContext('2d')

			context?.clearRect(0, 0, canvas.width, canvas.height)
		}

		forgetDrawing()

		setEmpty(true)

		emit(null)
	}, [forgetDrawing, emit])

	useImperativeHandle(
		ref,
		() => ({
			clear,
			toDataURL: (type, quality) => canvasRef.current?.toDataURL(type, quality) ?? null,
			isEmpty: () => empty,
		}),
		[clear, empty],
	)

	return {
		id: scope.id,
		containerRef,
		canvasRef,
		empty,
		// The value that the canvas does not hold yet. The pad shows it as an image
		// under the canvas, from the server markup until the canvas paints it.
		pendingValue: current === painted ? null : current,
		disabled: control.disabled === true,
		readOnly: control.readOnly === true,
		describedBy: control['aria-describedby'],
		validation: control.validation,
		press,
		clear,
	}
}
