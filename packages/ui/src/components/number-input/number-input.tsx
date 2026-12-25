'use client'

import { Minus, Plus } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ChangeEvent } from 'react'
import { announce } from '../../core/announcer'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/number-input'
import { clamp } from '../../utilities/clamp'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { IconButton } from '../icon-button'
import type { InputProps } from '../input'
import { Input } from '../input'

const messages = defineMessages({
	decrease: {
		id: 'ui.numberInput.decrease',
		defaultMessage: 'Decrease',
		description:
			'The name of the button that makes the value of a number field smaller by one step.',
	},
	increase: {
		id: 'ui.numberInput.increase',
		defaultMessage: 'Increase',
		description:
			'The name of the button that makes the value of a number field larger by one step.',
	},
})

/**
 * Props for {@link NumberInput}: {@link InputProps} with numeric `value`/range fields and a
 * number-valued change callback.
 *
 * @remarks `suffix` is withheld and `prefix` is not, which is the difference between a slot
 * this component owns and one it merely inherits. The steppers *are* the suffix, and a
 * consumer's own would replace them. The prefix slot is untouched here. A numeric field
 * with a unit or a currency mark in front of it is what it is for.
 */
export type NumberInputProps = Omit<
	InputProps,
	| 'type'
	| 'value'
	| 'defaultValue'
	| 'onChange'
	| 'onValueChange'
	| 'suffix'
	| 'min'
	| 'max'
	| 'step'
	| 'width'
> & {
	/** Controlled value. `undefined` leaves the field uncontrolled; `null` keeps it controlled and empty (CONVENTIONS §7.3). */
	value?: number | null
	/** Initial value when uncontrolled and not form-bound. Omit it to start empty. */
	defaultValue?: number
	/** Fires when the value changes, with the parsed value, or `null` when the field is cleared. */
	onValueChange?: (value: number | null) => void
	/** The lowest value. The blur and the steppers clamp to it. Omit it for no lower limit. */
	min?: number
	/** The highest value. The blur and the steppers clamp to it. Omit it for no upper limit. */
	max?: number
	/**
	 * Stepper increment; also sets the rounding precision of the steppers, and of the blur
	 * while `round` holds.
	 * @defaultValue 1
	 */
	step?: number
	/**
	 * Rounds the value to the `step` precision on blur. Set `false` to keep a typed value as
	 * it is. The blur then only clamps, and `step` drives only the steppers.
	 * @defaultValue true
	 */
	round?: boolean
	/**
	 * The width of the field. `auto` takes the width of the value or the
	 * placeholder, and grows with the value, where the layout does not give a
	 * width: in a flex row, or in a box that fits its content. A block, a
	 * stretched flex item, and a grid cell give their width, so there the
	 * field fills. `fill` takes the width of the container in each layout, as
	 * an {@link Input} does.
	 * @defaultValue 'auto'
	 */
	width?: InputProps['width']
}

/**
 * A number field with buttons that step the value up and down. On blur, it
 * clamps to `min`/`max` and rounds to the `step` precision, unless `round` is
 * `false`. It does not clamp or round during entry. It binds to an enclosing
 * Form field by `name`.
 *
 * @remarks Stays controlled whenever a `value` prop is present; binds to the
 * Form field named `name` otherwise. Raw input is stored verbatim while typing
 * and only clamped/rounded on blur, so an out-of-range value can briefly display
 * mid-entry. The stepper buttons are `tabIndex={-1}` and mutate silently, so
 * each step mirrors the new value through the live-region announcer (WCAG 4.1.3).
 * A step marks the bound Form field touched, as a toggle of a checkbox does.
 * Clamp/round-on-blur and the form's touched tracking compose with (rather than
 * replace) the consumer's `onBlur`. A blur of the window, such as a change of
 * the browser tab, keeps a half-typed value. A blur that leaves the value as it
 * is does not fire `onValueChange`. The steppers turn off while the field is disabled
 * or read-only, from its own prop or from an enclosing Control or Field. An
 * uncontrolled number input goes back to `defaultValue` on a native form reset,
 * and `onValueChange` reports it. A `min` of zero or more sets
 * `inputMode="decimal"`, so a phone shows a decimal keypad. Otherwise the
 * phone shows the keyboard of `type="number"`, which has a minus key.
 * @see {@link Input}
 * @see {@link CurrencyInput}
 */
export function NumberInput({
	value,
	defaultValue,
	onValueChange,
	min,
	max,
	step = 1,
	round: roundOnBlur = true,
	width = 'auto',
	disabled,
	readOnly,
	size,
	className,
	name: nameProp,
	ref,
	onBlur,
	...props
}: NumberInputProps) {
	const name = useControlName(nameProp)

	// The steppers follow the field: a disabled or read-only field, set here, on
	// an enclosing Control or Field, or by a locked scope, takes no step.
	const lock = useControlProps({ disabled, readOnly })

	const locked = Boolean(lock.disabled || lock.readOnly)

	const {
		value: current,
		resetRef,
		setValue: setCurrent,
		setTouched,
	} = useFormValue<number>(name, { value, defaultValue, onValueChange })

	const setRef = useComposedRefs(resetRef, ref)

	const precision = stepPrecision(step)

	const intl = useIntl()

	const round = (n: number) => Number(n.toFixed(precision))

	const clampValue = (n: number) =>
		clamp(n, min ?? Number.NEGATIVE_INFINITY, max ?? Number.POSITIVE_INFINITY)

	// Clamp AFTER rounding: `toFixed` rounds half-up, and rounding a clamped
	// value can land past min/max (e.g. max 10.05 at precision 1 → 10.1).
	const change = (delta: number) => {
		// From an empty field both steppers seed to `clamp(0, …)`, so Decrease lands
		// on 0 (or `min`) rather than `-step`. Deliberate and test-pinned.
		const next = current === undefined ? clampValue(round(0)) : clampValue(round(current + delta))

		setCurrent(next)

		// A step is a finished edit, and it can leave the input without a blur.
		setTouched()

		// The steppers are tabIndex -1 and mutate silently for AT virtual-cursor
		// users; mirror the new value through the announcer (WCAG 4.1.3).
		// The default of 3 decimals would round the value of a smaller step.
		announce(intl.formatNumber(next, { maximumFractionDigits: 20 }))
	}

	const atMin = min !== undefined && current !== undefined && current <= min
	const atMax = max !== undefined && current !== undefined && current >= max

	const decrease = () => change(-step)
	const increase = () => change(step)

	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const raw = event.target.value

		if (raw === '') {
			setCurrent(undefined)

			return
		}

		const parsed = Number(raw)

		if (Number.isNaN(parsed)) return

		// Stores the raw value while typing; clamps on blur instead.
		setCurrent(parsed)
	}

	// The consumer's onBlur runs first. Clamp, round, and the touched mark run
	// whatever it does (CONVENTIONS.md §3.9).
	const handleBlur = composeEventHandlers(
		onBlur,
		(event) => {
			setTouched()

			if (current === undefined || isWindowBlur(event)) return

			// A blur that leaves the value as it is emits nothing.
			const next = clampValue(roundOnBlur ? round(current) : current)

			if (next !== current) setCurrent(next)
		},
		{ checkForDefaultPrevented: false },
	)

	return (
		<Input
			ref={setRef}
			type="number"
			// The decimal keypad of a phone has no minus key, so only a field
			// that cannot go below zero takes it.
			inputMode={min !== undefined && min >= 0 ? 'decimal' : undefined}
			data-slot="number-input"
			name={name}
			disabled={disabled}
			readOnly={readOnly}
			size={size}
			width={width}
			value={current ?? ''}
			onChange={handleChange}
			onBlur={handleBlur}
			min={min}
			max={max}
			step={step}
			className={cn(k().base, className)}
			suffix={
				// Keep focus on the input when a stepper is pressed. The buttons are
				// tabIndex -1 and mutate silently, so a focus shift would blur the
				// input and end an enclosing edit (e.g. a Grid editable cell, whose
				// numeric editor commits on blur) before the click's step lands.
				// preventDefault cancels only the focus move; the click still fires.
				// The gap also caps the hit areas (`TouchTarget`), so the two buttons
				// split it and do not overlap, and neither reaches over the input.
				<span className="pointer-events-auto flex items-center touch-gap-x-0.5">
					<IconButton
						tabIndex={-1}
						disabled={locked || atMin}
						aria-label={intl.formatMessage(messages.decrease)}
						icon={Minus}
						onMouseDown={(event) => event.preventDefault()}
						onClick={decrease}
					/>
					<IconButton
						tabIndex={-1}
						disabled={locked || atMax}
						aria-label={intl.formatMessage(messages.increase)}
						icon={Plus}
						onMouseDown={(event) => event.preventDefault()}
						onClick={increase}
					/>
				</span>
			}
			{...props}
		/>
	)
}

/**
 * Decimal places implied by `step`, robust to scientific notation.
 * `(1e-7).toString()` is `'1e-7'`, which a naive `split('.')` reads as
 * precision 0, rounding every entry to an integer.
 *
 * @returns Count of fraction digits to round to; `0` for integer steps.
 * @internal
 */
function stepPrecision(step: number): number {
	const text = step.toString()

	const match = text.match(/^(\d+)?(?:\.(\d+))?[eE]([+-]?\d+)$/)

	if (match) {
		const mantissaDecimals = match[2]?.length ?? 0

		return Math.max(0, mantissaDecimals - Number(match[3]))
	}

	return text.split('.')[1]?.length ?? 0
}
