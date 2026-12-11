'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { TouchTarget } from '../../primitives/touch'
import type { RadioVariants } from '../../recipes/kata/radio'
import { k } from '../../recipes/kata/radio'
import { RadioDisc } from './radio-disc'
import { useRadioChecked } from './use-radio-checked'
import { useRadioInput } from './use-radio-input'

/** Props for {@link Radio}: the recipe `color` and the `size` step, plus native `<input>` attributes (less `type`/`size`). */
export type RadioProps = RadioVariants & {
	/**
	 * Keeps the radio as it is. A click, a Space press, or an arrow key does not
	 * check it, and `onChange` does not fire. The radio keeps the focus, and it
	 * submits its value when it is checked. It does not set `aria-readonly`,
	 * because ARIA defines it on the group. It sets `data-readonly` on the
	 * input, so the radio and its label show the default cursor. When omitted, it
	 * takes the value of the {@link RadioGroup} when the group sets `readOnly`,
	 * and else of an enclosing `<Control>` or `<Field>`. A radio in a read-only
	 * group is read-only too, whatever it sets.
	 * @defaultValue `false`, or the `readOnly` of the RadioGroup, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state on or off, over the Control. When omitted, a radio
	 * in an invalid {@link RadioGroup} is invalid too, and else it inherits from
	 * the enclosing Control.
	 * @defaultValue `false`, or the state of the RadioGroup, or `true` when the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
} & Omit<ComponentProps<'input'>, 'type' | 'size' | 'readOnly'>

/**
 * A radio button with its label. Its id, disabled, required, readOnly, and
 * invalid state resolve from the enclosing Control. A read-only
 * {@link RadioGroup} also makes the radio read-only. In a RadioGroup, the radio
 * does not adopt the id or the description of a `<Field>` or `<Control>` that
 * holds the group. Wrap it in a {@link RadioField} to give it an id. The circle
 * takes the step of the nearest density scope, and an explicit `size` opens a
 * scope on the label. The hit area floors at the minimums of `TouchTarget`, 24
 * px on a fine pointer and 44 px on a coarse pointer, and the box keeps its
 * size. Outside a RadioGroup, an `aria-labelledby` merges after the label of
 * the enclosing Field, and it wins over `aria-label`.
 *
 * The disc of a checked radio is a `Mark`. In a {@link RadioGroup}, a press
 * or a key that checks a different radio travels the disc to it. A radio
 * outside a group paints its disc with no motion.
 *
 * @remarks Unlike {@link Checkbox} and {@link Switch}, this binds no Form
 * field. It has no internal checked state, and stays a native input controlled
 * by `checked`/`defaultChecked` and a shared `name`. An uncontrolled radio
 * reads its input after each change of a radio, after each click on a radio,
 * and after each form reset, so its disc follows the native state. A script
 * that checks a radio fires no event, so the disc moves at the next event. Until
 * then, the circle of the checked radio paints the look of the disc, and the
 * disc of the cleared radio hides. Group radios with
 * {@link RadioGroup} and a common `name` for single-selection.
 *
 * `name` here is the native grouping name, not the CONVENTIONS §7.2 value
 * binding it carries on Checkbox and Switch. A radio group is one value across
 * N inputs, not a boolean per input, so no per-radio binding is correct. Inside
 * a Form, hold the group's value in the form field and drive each radio's
 * `checked` from it.
 */
export function Radio({
	className,
	color,
	size,
	id,
	disabled,
	readOnly,
	required,
	invalid,
	ref,
	checked,
	defaultChecked,
	onChange,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: RadioProps) {
	const { disabled: resolvedDisabled, inputProps } = useRadioInput({
		id,
		disabled,
		readOnly,
		required,
		invalid,
		onChange,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	const inputRef = useRef<HTMLInputElement>(null)

	const setRef = useComposedRefs(ref, inputRef)

	const on = useRadioChecked(inputRef, checked, defaultChecked)

	const slots = k({ color })

	return (
		<label
			data-slot="control"
			data-density={size}
			data-disabled={dataAttr(resolvedDisabled)}
			className={cn(slots.base, className)}
		>
			<TouchTarget>
				<input
					// Consumer props spread first; `type`, the native grouping `name`,
					// the read-only guard, the validation attributes, and data-slot
					// below take precedence. Radio carries no §7.2 value binding (see
					// the remarks above).
					{...props}
					type="radio"
					data-slot="radio"
					ref={setRef}
					checked={checked}
					defaultChecked={defaultChecked}
					{...inputProps}
					className={slots.input}
				/>
				<RadioDisc checked={on} className={slots.disc} />
			</TouchTarget>
		</label>
	)
}
