'use client'

import { Check, Minus } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ChangeEventHandler, ComponentProps } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isUnset } from '../../primitives/form/form-empty'
import { useFormToggle } from '../../primitives/form/use-form-toggle'
import { Glyph } from '../../primitives/glyph/glyph'
import { TouchTarget } from '../../primitives/touch'
import type { CheckboxVariants } from '../../recipes/kata/checkbox'
import { k } from '../../recipes/kata/checkbox'
import { useControl } from '../control/context'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import type { CheckboxGroupSelection } from './context'
import { useCheckboxGroup } from './context'

/** Props for {@link Checkbox}. */
export type CheckboxProps = CheckboxVariants & {
	/**
	 * Renders the partial tri-state, regardless of `checked`: a minus glyph, a
	 * `data-indeterminate` attribute on the input, and the `indeterminate` DOM property.
	 * @defaultValue false
	 */
	indeterminate?: boolean
	/**
	 * Keeps the state of the box. A click or a Space press does not change it,
	 * and `onChange` does not fire. The box keeps the focus, submits its value,
	 * and sets `aria-readonly`. When omitted, it takes the value of an enclosing
	 * `<Control>` or `<Field>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
} & Omit<ComponentProps<'input'>, 'type' | 'size' | 'readOnly'>

/**
 * The checked state and the change handler of a box in a group that holds a
 * value: the box is checked when the value of the group holds its `value`, and
 * a toggle adds or removes its `value` after `onChange`. With no `selection`,
 * the box keeps its own `checked` and `onChange`.
 */
function followGroup(
	selection: CheckboxGroupSelection | undefined,
	value: CheckboxProps['value'],
	checked: boolean | undefined,
	onChange: ChangeEventHandler<HTMLInputElement> | undefined,
) {
	if (!selection) return { checked, onChange }

	return {
		checked: selection.value.includes(value),
		onChange: ((event) => {
			onChange?.(event)

			selection.toggle(value, event.target.checked)
		}) satisfies ChangeEventHandler<HTMLInputElement>,
	}
}

/**
 * A checkbox with its label. It can also show an `indeterminate` state. Binds
 * to enclosing Form and Control context for `name` and validation. In a
 * {@link CheckboxGroup} that holds a value, a box with a `value` and no
 * `checked` follows the group. It is checked when the value of the group holds
 * its `value`. A toggle adds or removes its `value` after `onChange`. The box
 * takes the step of the nearest density scope, and an explicit `size` opens a
 * scope on the label. An explicit `checked` prop wins over the bound field;
 * `onChange` fires in either mode. `defaultChecked` reaches the element only
 * while the checkbox is uncontrolled, so a bound checkbox ignores it (§7.2).
 * `className`, `style`, and `hidden` go to the visible box, and the other
 * native attributes go to the input. The hit area floors at the minimums of
 * `TouchTarget`, 24 px on a fine pointer and 44 px on a coarse pointer, and the
 * box keeps its size. Outside a CheckboxGroup, an `aria-labelledby` merges
 * after the label of the enclosing Field, and it wins over `aria-label`.
 */
export function Checkbox({
	className,
	style,
	hidden,
	color,
	size,
	indeterminate,
	id,
	disabled,
	readOnly,
	required,
	invalid,
	ref,
	name: nameProp,
	value,
	checked,
	defaultChecked,
	onChange,
	onBlur,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: CheckboxProps) {
	const group = useCheckboxGroup()

	const fieldName = useControlName(nameProp)

	// The group takes the name of the Field, and its boxes do not.
	const name = group ? nameProp : fieldName

	// A box with its own `checked` keeps it, as an explicit `checked` wins over
	// a bound field (CONVENTIONS §7.2). A box with no `value` has nothing to
	// give the group, so it keeps its own state too.
	const selection = checked === undefined && value !== undefined ? group?.selection : undefined

	const {
		checked: resolvedChecked,
		onChange: resolvedOnChange,
		onBlur: resolvedOnBlur,
		invalid: boundInvalid,
	} = useFormToggle({ name, onBlur, ...followGroup(selection, value, checked, onChange) })

	// A bare checkbox of a group in a `<Field>` sees the Control of the Field. The
	// id, the label, and the description of that Control are for the group, so
	// the checkbox keeps only its own, as a radio of a RadioGroup does. In a group, the
	// `required` state of a Control is for the group, so only the prop of the
	// checkbox makes it required.
	const controlId = useControl()?.id

	const groupField = controlId !== undefined && controlId === group?.fieldId

	const {
		id: controlledId,
		disabled: resolvedDisabled,
		required: resolvedRequired,
		readOnly: resolvedReadOnly,
		validation,
		'aria-labelledby': controlledLabelledBy,
		'aria-describedby': controlledDescribedBy,
	} = useControlProps({
		id: groupField ? undefined : id,
		disabled,
		required: group ? required === true : required,
		readOnly,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
		invalid: boundInvalid,
		explicitInvalid: invalid ?? group?.invalid,
	})

	const resolvedId = groupField ? id : controlledId

	const resolvedLabelledBy = groupField ? ariaLabelledBy : controlledLabelledBy

	const resolvedDescribedBy = groupField ? ariaDescribedBy : controlledDescribedBy

	const scope = useControlScope(name, resolvedId, {
		required: resolvedRequired,
		disabled: resolvedDisabled,
		isEmpty: isUnset,
	})

	const inputRef = useRef<HTMLInputElement>(null)

	const setRef = useComposedRefs(inputRef, ref, selection?.resetRef)

	// `indeterminate` is a DOM property with no attribute; sync it before paint.
	// A server render runs no effect, so the input also carries
	// `data-indeterminate`. The kata keys the fill and the mark on that attribute.
	useLayoutEffect(() => {
		if (inputRef.current) inputRef.current.indeterminate = !!indeterminate
	}, [indeterminate])

	// An activation clears the property. The prop does not change, so the effect
	// does not run again. The wrapper writes the property back, then calls the
	// resolved handler. It attaches only while the prop is true, the box is
	// read-only, or a handler resolves. React then keeps its warning for a
	// `checked` input with no `onChange` in the other cases.
	//
	// A read-only box undoes the toggle and does not call the resolved handler.
	// The write goes through the setter, so the change tracker of React keeps the
	// correct value. A canceled click gets the same undo. React reads the toggle
	// before the browser restores the value, so it sends a change that does not
	// occur. The `onClick` handlers run before this handler, so the click event
	// shows the cancel. Without the undo, React then misses the next change.
	const handleChange: ChangeEventHandler<HTMLInputElement> | undefined =
		indeterminate || resolvedReadOnly || resolvedOnChange
			? (event) => {
					const input = event.currentTarget

					input.indeterminate = !!indeterminate

					if (resolvedReadOnly || event.nativeEvent.defaultPrevented) {
						input.checked = !input.checked

						return
					}

					resolvedOnChange?.(event)
				}
			: undefined

	const Mark = indeterminate ? Minus : Check

	const slots = k({ color })

	return (
		<label
			data-slot="control"
			data-density={size}
			data-disabled={dataAttr(resolvedDisabled)}
			hidden={hidden}
			style={style}
			className={cn(slots.base, className)}
		>
			<TouchTarget>
				<input
					// Consumer props spread first; the resolved §7.2 binding, the
					// read-only state, the validation attributes, data-slot, and the
					// state that the kata reads take precedence.
					{...props}
					type="checkbox"
					data-slot="checkbox"
					data-indeterminate={dataAttr(indeterminate)}
					ref={setRef}
					id={scope.id}
					name={name ?? selection?.name}
					value={value}
					disabled={resolvedDisabled}
					required={resolvedRequired}
					checked={resolvedChecked}
					defaultChecked={resolvedChecked === undefined ? defaultChecked : undefined}
					onChange={handleChange}
					onBlur={resolvedOnBlur}
					aria-readonly={ariaAttr(resolvedReadOnly)}
					aria-labelledby={resolvedLabelledBy}
					aria-describedby={resolvedDescribedBy}
					{...validation}
					className={slots.input}
				/>
				<Glyph icon={Mark} data-slot="checkbox-check" className={slots.mark} strokeWidth={2} />
			</TouchTarget>
		</label>
	)
}
