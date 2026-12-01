'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, CSSProperties } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useFormValue } from '../../primitives/form/use-form-value'
import { k, type SliderVariants } from '../../recipes/kata/slider'
import { clamp } from '../../utilities/clamp'
import { invalidAttrs } from '../../utilities/invalid-attrs'
import { pct } from '../../utilities/pct'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'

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
	>

/**
 * A track with a thumb that sets one value in a range. It is controlled or
 * uncontrolled. It resolves `id`, `disabled`, `readOnly`, and `invalid` from an
 * enclosing Control or Field, and binds to an enclosing Form field by `name`.
 * The slider takes the step of the nearest density scope, and an explicit
 * `size` opens a scope on the input. The fill position is exposed as a
 * `--slider-value` CSS variable. An `aria-labelledby` merges after the label
 * of the enclosing Field, and it wins over `aria-label`.
 *
 * @remarks Renders a native `<input type="range">`, so screen-reader semantics
 * and arrow-key stepping come from the platform; only `aria-valuetext` is
 * augmented via `getValueText`. `defaultValue` falls back to `min` (an
 * uncontrolled slider with no default sits at the low end). A value off the
 * step grid or out of `[min, max]` shows as the native input shows it: snapped
 * to the grid and clamped. The fill and `getValueText` take that value, and the
 * slider does not report it through `onValueChange`. `required` is
 * intentionally not resolved from context: a range input always carries a value
 * and HTML constraint validation ignores the attribute.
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
	id,
	disabled,
	readOnly,
	invalid,
	name,
	onBlur,
	ref,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: SliderProps) {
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

	const setRef = useComposedRefs(resetRef, ref)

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

	return (
		<input
			type="range"
			data-slot="slider"
			data-density={size}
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
			className={cn(k({ color }).base, className)}
			style={{ ...style, '--slider-value': `${percent}%` } as CSSProperties}
			{...props}
		/>
	)
}
