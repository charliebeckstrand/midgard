'use client'

import type { ElementType, ReactElement, ReactNode } from 'react'
import { Children, cloneElement, isValidElement } from 'react'
import type { FieldProps } from '../../../components/fieldset'
import { Description, Field, Label, Message } from '../../../components/fieldset'
import { cn } from '../../../core/cn'
import { useFormFiltersAxis } from './context'

/** Fieldset decoration types passed through untouched rather than given the slot name. @internal */
const DECORATION_TYPES = new Set<ElementType>([Label, Description, Message])

/** Props for {@link FormFiltersField}. */
export type FormFiltersFieldProps = Omit<FieldProps, 'children'> & {
	/** Key this field owns within the {@link FormFilters} value record. */
	name: string
	/** The control, with an optional `Label`, `Description`, or `Message`. */
	children: ReactNode
}

/**
 * A field of the enclosing {@link FormFilters} that binds one named slot of its
 * value to a control. The field gives the slot `name` to the first child that
 * is not a decoration. A `Label`, a `Description`, or a `Message` stays as it
 * is.
 *
 * @remarks
 * The bar is the form store of its fields, so the field follows the rule of a
 * `Form`. A control binds the slot of its `name`. Each control that binds a
 * `Form` field binds a slot the same way, a wrapper that passes `name` to one
 * of them included. The own `value` or `checked` of a control wins over the
 * slot, as in a `Form`. Must render inside a `FormFilters`.
 *
 * A custom control binds its slot through the `name` that it gets, as it binds
 * a field of a `Form`. It takes a `name` prop and gives it to `useFormValue`,
 * which reads and writes the slot of the bar. Do this for a group of `Radio`
 * controls, because a `Radio` takes its `name` as the native group name and
 * binds no field. Do it also for a control that does not bind by `name`, or
 * for a control whose value needs a change before the slot holds it.
 *
 * @example
 * ```tsx
 * function Rating({ name }: { name?: string }) {
 * 	const { value, setValue } = useFormValue<number>(name, {})
 *
 * 	return <RatingPicker value={value} onValueChange={setValue} />
 * }
 *
 * <FormFiltersField name="rating">
 * 	<Label>Rating</Label>
 * 	<Rating />
 * </FormFiltersField>
 * ```
 */
export function FormFiltersField({ name, children, className, ...props }: FormFiltersFieldProps) {
	const { width } = useFormFiltersAxis()

	// The first non-decoration child is the control. An object, not a `let`:
	// the React Compiler rejects a reassignment inside a callback.
	const control = { named: false }

	const processed = Children.map(children, (child) => {
		if (!isValidElement(child) || DECORATION_TYPES.has(child.type as ElementType)) return child

		if (control.named) return child

		control.named = true

		return cloneElement(child as ReactElement<{ name?: string }>, { name })
	})

	return (
		<Field {...props} className={cn(width, className)}>
			{processed}
		</Field>
	)
}
