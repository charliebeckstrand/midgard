'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ComponentProps, PointerEvent, PointerEventHandler } from 'react'
import { useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useFormValue } from '../../primitives/form/use-form-value'
import type { SliderVariants } from '../../recipes/kata/slider'
import { k } from '../../recipes/kata/slider'
import { clamp } from '../../utilities/clamp'
import { invalidAttrs } from '../../utilities/invalid-attrs'
import { pct } from '../../utilities/pct'
import { setNativeValue } from '../../utilities/set-native-value'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useSliderPress } from './use-slider-press'

/** A consumer pointer handler does not cancel the press, so each press keeps exactly one end. */
const ungated = { checkForDefaultPrevented: false }

/**
 * Sets the value of a native input as the browser does for a person: through
 * the native setter, which snaps a range value to its step grid and clamps it,
 * and with a bubbling `input` event when the value changes. React and each
 * listener of the form see the change.
 */
function writeNativeValue(input: HTMLInputElement, value: string) {
	const prev = input.value

	setNativeValue(input, value)

	if (input.value !== prev) input.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * The value that a native range input shows for `value`. The input clamps the
 * value into `[min, max]` and snaps it to the nearest point of the step grid,
 * which starts at `min`. A grid point past `max` falls back to the last point
 * in the range. A tie rounds up, as in the browser.
 */
function nativeRangeValue(value: number, min: number, max: number, step: number) {
	// A `max` below `min` takes the value of `min` in the browser, and a `step`
	// that is not positive takes the default step of 1.
	const top = Math.max(min, max)

	const unit = step > 0 ? step : 1

	const steps = Math.round((clamp(value, min, top) - min) / unit)

	// The rounding removes float error: 0.3 / 0.1 is 2.999…, and its floor drops
	// the last point of the grid.
	const last = Math.floor(parseFloat(((top - min) / unit).toFixed(10)))

	const snapped = min + Math.min(steps, last) * unit

	return parseFloat(snapped.toFixed(10))
}

type SliderBaseProps = SliderVariants & {
	/** Controlled value. Without it, the slider takes the bound field, or holds its own value. */
	value?: number
	/** Initial value when uncontrolled and not form-bound. */
	defaultValue?: number
	/** Fires when the value changes. */
	onValueChange?: (value: number) => void
	/** The lowest value. @defaultValue 0 */
	min?: number
	/** The highest value. @defaultValue 100 */
	max?: number
	/** The size of each step of the value. @defaultValue 1 */
	step?: number
	/** Formats the value for assistive tech (`aria-valuetext`): currency, ratings, levels announce as meaningful text instead of a bare number. */
	getValueText?: (value: number) => string
	/**
	 * Keeps the value of the slider. A drag or a key does not change it, and
	 * `onValueChange` does not fire. The slider keeps the focus, submits its
	 * value, and sets `aria-readonly`. When omitted, it takes the value of an
	 * enclosing `<Control>` or `<Field>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Fires when a pointer drag starts. Pair it with
	 * {@link SliderBaseProps.onDragEnd} to bracket the drag.
	 *
	 * `onValueChange` reports the value, not the gesture. It also fires once per
	 * move for the whole drag. Use this callback to hold expensive work down while
	 * the drag runs. An arrow-key step has no drag lifecycle, so it fires neither
	 * callback. A press of a finger or a pen grabs the thumb when it starts to
	 * move along the track, or on the release of a tap, so its start arrives
	 * then. A press of a read-only slider starts no drag.
	 */
	onDragStart?: () => void
	/**
	 * Fires when a pointer drag ends. The pointer lift, a cancel, a lost capture,
	 * and a slider that leaves the page all end the drag. Exactly one end follows
	 * each start.
	 *
	 * The settled value already went through `onValueChange`. When the drag
	 * changed the value, the native `change` event of the input fires before
	 * this callback. A drag that ends at its start value fires no `change`
	 * event, but it still ends. This callback marks only the end of the drag.
	 * Use it to persist the value, or to release what
	 * {@link SliderBaseProps.onDragStart} held.
	 */
	onDragEnd?: () => void
	/** Fires on a press on the slider. The host takes the pointer, so the event comes from the host. */
	onPointerDown?: PointerEventHandler<HTMLSpanElement>
	/** Fires on a move of the pointer over the slider, and of a press that the slider holds. */
	onPointerMove?: PointerEventHandler<HTMLSpanElement>
	/** Fires on the release of a press. */
	onPointerUp?: PointerEventHandler<HTMLSpanElement>
	/** Fires when the browser cancels a press, such as for the scroll of the page. */
	onPointerCancel?: PointerEventHandler<HTMLSpanElement>
	/** Fires when the host loses the capture of a press. */
	onLostPointerCapture?: PointerEventHandler<HTMLSpanElement>
}

/** Props for {@link Slider}: the controllable value triad, `min`/`max`/`step` bounds, `getValueText` for assistive tech, plus `size`/`color` variants atop native range-`<input>` attributes. */
export type SliderProps = SliderBaseProps &
	Omit<
		ComponentProps<'input'>,
		| 'value'
		| 'defaultValue'
		| 'onChange'
		| 'min'
		| 'max'
		| 'step'
		| 'type'
		| 'size'
		| 'color'
		| 'readOnly'
		| 'onDragStart'
		| 'onDragEnd'
		| 'onPointerDown'
		| 'onPointerMove'
		| 'onPointerUp'
		| 'onPointerCancel'
		| 'onLostPointerCapture'
	>

/**
 * A track with a thumb that sets one value in a range. It is controlled or
 * uncontrolled. It resolves `id`, `disabled`, `readOnly`, and `invalid` from an
 * enclosing Control or Field, and binds to an enclosing Form field by `name`.
 * The slider takes the step of the nearest density scope, and an explicit
 * `size` opens a scope on the slider. The fill position is exposed as a
 * `--slider-value` CSS variable. An `aria-labelledby` merges after the label
 * of the enclosing Field, and it wins over `aria-label`.
 *
 * @remarks A host draws the track and the thumb around a native
 * `<input type="range">`. The input takes the keys, the focus, the form value,
 * and the screen-reader semantics, so arrow-key stepping comes from the
 * platform; only `aria-valuetext` is augmented via `getValueText`. The host
 * takes the pointer, with the touch rule of each slider: a mouse press moves
 * the value at once, and a finger moves it only on a swipe along the track or
 * on a tap, so a vertical swipe scrolls the page. A pointer writes the value
 * through the input, so its `input` events fire for each move, and one `change`
 * event fires at the release. `className`, `style`, `hidden`, and the pointer
 * handlers go on the host; the ref and each other prop go on the input. The
 * input takes no pointer, so a mouse, touch, or click handler on it gets only
 * the events that reach the input another way, such as the click of its label.
 *
 * `defaultValue` falls back to `min` (an uncontrolled slider with no default
 * sits at the low end). A value off the step grid or out of `[min, max]` shows
 * as the native input shows it: snapped to the grid and clamped. The fill and
 * `getValueText` take that value, and the slider does not report it through
 * `onValueChange`. `required` is intentionally not resolved from context: a
 * range input always carries a value and HTML constraint validation ignores the
 * attribute.
 * @see {@link RangeSlider} for the dual-thumb variant.
 */
export function Slider({
	value,
	defaultValue,
	onValueChange,
	min = 0,
	max = 100,
	step = 1,
	getValueText,
	size,
	color,
	className,
	style,
	hidden,
	id,
	disabled,
	readOnly,
	invalid,
	name: nameProp,
	onBlur,
	onDragStart,
	onDragEnd,
	onPointerDown,
	onPointerMove,
	onPointerUp,
	onPointerCancel,
	onLostPointerCapture,
	ref,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: SliderProps) {
	const name = useControlName(nameProp)

	const {
		value: bound,
		resetRef,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<number>(name, {
		value,
		defaultValue: defaultValue ?? min,
		onValueChange: (next) => {
			if (next != null) onValueChange?.(next)
		},
	})

	// The native input moves the thumb to the step grid in `[min, max]`. The
	// fill and the value text read that value, so they stay on the thumb.
	const current = nativeRangeValue(bound ?? min, min, max, step)

	const inputRef = useRef<HTMLInputElement>(null)
	const trackRef = useRef<HTMLSpanElement>(null)
	const thumbRef = useRef<HTMLSpanElement>(null)

	const setRef = useComposedRefs(resetRef, inputRef, ref)

	const percent = pct(current, min, max)

	// Resolves id/disabled/readOnly/describedby from a wrapping Control or Field, falling
	// back to a generated id (the same chain Input uses). A sibling <Label
	// htmlFor> (or a <Field><Label> with no explicit id) names the input via
	// this id. `required` is not resolved: a range input always has a value and
	// HTML constraint validation ignores the attribute; only invalid +
	// describedby carry meaning here.
	const controlProps = useControlProps({
		id,
		disabled,
		readOnly,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
		invalid: boundInvalid,
		explicitInvalid: invalid,
	})

	const scope = useControlScope(name, controlProps.id)

	// The value of the input when the press took the thumb, or `null` when no
	// press holds the thumb. The release fires `change` when the value differs,
	// as a native range does. A press that took the thumb also owes one drag end.
	const pressValueRef = useRef<string | null>(null)

	// Each call comes from a pointer, so `focusFromInput` gives the focus
	// without a ring. `preventScroll` keeps the track under the pointer.
	const focusInput = () => focusFromInput(inputRef.current, { preventScroll: true })

	const writeRatio = (ratio: number) => {
		if (inputRef.current) writeNativeValue(inputRef.current, String(min + ratio * (max - min)))
	}

	const { ref: holdRef, ...pointer } = useSliderPress({
		disabled: controlProps.disabled === true,
		readOnly: controlProps.readOnly === true,
		trackRef,
		thumbRef,
		onGrab: (ratio, jump) => {
			focusInput()

			pressValueRef.current = inputRef.current?.value ?? ''

			onDragStart?.()

			if (jump) writeRatio(ratio)
		},
		onDrag: writeRatio,
		onFocus: focusInput,
		onEnd: () => {
			const input = inputRef.current

			const start = pressValueRef.current

			pressValueRef.current = null

			// A read-only press took no thumb, so it closes no drag.
			if (start === null) return

			if (input && input.value !== start) {
				input.dispatchEvent(new Event('change', { bubbles: true }))
			}

			onDragEnd?.()
		},
	})

	// A disabled `<fieldset>` disables the input with no prop, so the press reads the input too.
	const pressUnlessDisabled = (event: PointerEvent<HTMLSpanElement>) => {
		if (!event.currentTarget.querySelector(':disabled')) pointer.onPointerDown(event)
	}

	const slots = k({ color })

	return (
		<span
			ref={holdRef}
			data-slot="slider-control"
			data-density={size}
			data-disabled={dataAttr(controlProps.disabled)}
			hidden={hidden}
			className={cn(slots.base, className)}
			style={{ ...style, '--slider-value': `${percent}%` } as CSSProperties}
			// The press runs after each consumer handler, also one that cancels the
			// event, so each press keeps exactly one end.
			onPointerDown={composeEventHandlers(onPointerDown, pressUnlessDisabled, ungated)}
			onPointerMove={composeEventHandlers(onPointerMove, pointer.onPointerMove, ungated)}
			onPointerUp={composeEventHandlers(onPointerUp, pointer.onPointerUp, ungated)}
			onPointerCancel={composeEventHandlers(onPointerCancel, pointer.onPointerCancel, ungated)}
			onLostPointerCapture={composeEventHandlers(
				onLostPointerCapture,
				pointer.onLostPointerCapture,
				ungated,
			)}
		>
			<input
				type="range"
				data-slot="slider"
				ref={setRef}
				id={scope.id}
				disabled={controlProps.disabled}
				aria-labelledby={controlProps['aria-labelledby']}
				aria-describedby={controlProps['aria-describedby']}
				aria-readonly={ariaAttr(controlProps.readOnly)}
				{...invalidAttrs(controlProps.invalid)}
				min={min}
				max={max}
				step={step}
				name={name}
				aria-valuetext={getValueText?.(current)}
				value={current}
				// A native range input ignores `readonly`. React holds the value of the
				// input, so a change that the slider does not write goes back.
				onChange={(event) => {
					if (!controlProps.readOnly) setValue(Number(event.target.value))
				}}
				// The touched mark runs whatever the caller does (CONVENTIONS.md §3.9).
				onBlur={composeEventHandlers(onBlur, setTouched, { checkForDefaultPrevented: false })}
				className={slots.input}
				{...props}
			/>
			<span ref={trackRef} data-slot="slider-track" className={slots.track}>
				<span data-slot="slider-fill" className={slots.fill} />
			</span>
			<span ref={thumbRef} data-slot="slider-thumb" aria-hidden="true" className={slots.thumb} />
		</span>
	)
}
