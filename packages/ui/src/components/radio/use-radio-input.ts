'use client'

import type { ChangeEventHandler, ComponentProps } from 'react'
import { dataAttr } from '../../core/data-attr'
import { useControl } from '../control/context'
import { useControlProps } from '../control/use-control-props'
import type { RadioGroupSelection } from './context'
import { useRadioGroup } from './context'

/** What {@link useRadioInput} reads: the props of a radio that the group and the Control resolve. @internal */
type RadioInputOptions = Pick<
	ComponentProps<'input'>,
	| 'id'
	| 'name'
	| 'value'
	| 'checked'
	| 'defaultChecked'
	| 'disabled'
	| 'required'
	| 'onChange'
	| 'aria-labelledby'
	| 'aria-describedby'
> & {
	readOnly?: boolean
	invalid?: boolean
}

/**
 * The checked state and the change handler of a radio in a group that holds a
 * value: the radio is checked when its `value` is the value of the group, and
 * a change sets the value of the group after `onChange`. With no `selection`,
 * the radio keeps its own `checked` and `onChange`.
 */
function followGroup(
	selection: RadioGroupSelection | undefined,
	value: RadioInputOptions['value'],
	checked: boolean | undefined,
	onChange: ChangeEventHandler<HTMLInputElement> | undefined,
) {
	if (!selection) return { checked, onChange }

	return {
		checked: Object.is(selection.value, value),
		onChange: ((event) => {
			onChange?.(event)

			selection.select(value)
		}) satisfies ChangeEventHandler<HTMLInputElement>,
	}
}

/**
 * The props of the native input of a radio, resolved from the {@link RadioGroup}
 * and the enclosing Control: the id, the grouping name, the checked state, the
 * disabled, required, and read-only state, the validation attributes, the
 * label and the description, and the change handler that keeps a read-only
 * radio as it is. {@link Radio} and {@link RadioCard} share it, so a radio
 * follows one rule in each form.
 *
 * In a group that holds a value, a radio with a `value` and no `checked`
 * follows the group. It is checked when its `value` is the value of the group.
 * A change sets the value of the group after the `onChange` of the radio. A radio that
 * follows the group and has no `name` takes the grouping name of the group.
 *
 * @internal
 */
export function useRadioInput({
	id,
	name,
	value,
	checked,
	defaultChecked,
	disabled,
	readOnly,
	required,
	invalid,
	onChange,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
}: RadioInputOptions) {
	const group = useRadioGroup()

	// A bare radio of a group in a `<Field>` sees the Control of the Field. The
	// id, the label, and the description of that Control are for the group, so
	// the radio keeps only its own. Two radios with the Field id would share one id. It
	// still takes `disabled`, `required`, `readOnly`, and the validation state,
	// because those apply to each radio of the group. A `<RadioField>` in the
	// group gives a different id, so its radio takes all of its Control.
	const controlId = useControl()?.id

	const groupField = controlId !== undefined && controlId === group.fieldId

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
		required,
		// A read-only group makes each radio read-only, whatever the radio sets.
		// A group with `readOnly={false}` gives `false`, so it wins over a Control,
		// unless the radio sets `readOnly`. A locked scope still wins.
		readOnly: group.readOnly === undefined ? readOnly : group.readOnly || readOnly === true,
		explicitInvalid: invalid ?? group.invalid,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	const resolvedId = groupField ? id : controlledId

	const resolvedLabelledBy = groupField ? ariaLabelledBy : controlledLabelledBy

	const resolvedDescribedBy = groupField ? ariaDescribedBy : controlledDescribedBy

	// A radio with its own `checked` keeps it, as an explicit `checked` wins
	// over a bound field (CONVENTIONS §7.2). A radio with no `value` has nothing
	// to give the group, so it keeps its own state too.
	const selection = checked === undefined && value !== undefined ? group.selection : undefined

	const { checked: resolvedChecked, onChange: resolvedChange } = followGroup(
		selection,
		value,
		checked,
		onChange,
	)

	// A read-only radio undoes the check and does not call the consumer handler.
	// The write goes through the setter, so the change tracker of React keeps the
	// correct value, as on Checkbox. The click also cleared the old radio of the
	// group, and the radio cannot know which one it was. So the handler also
	// cancels the click, because the change event of a radio comes from its
	// click. The browser then checks the old radio again, and React does the same
	// for a controlled group.
	//
	// In an uncontrolled group, React reads the old radio before the browser
	// checks it again, so the change tracker of React records it as clear. The
	// browser restore does not go through the setter. So after the click task,
	// the handler writes each checked radio of the group through the setter
	// again. A later click on the old radio then fires no `onChange`.
	//
	// A click that an `onClick` cancels gets the same undo. React reads the check
	// before the browser restores the group, so it sends a change that does not
	// occur. The `onClick` handlers run before this handler, so the click event
	// shows the cancel. The wrapper attaches only while the radio is read-only or
	// has a handler. React then keeps its warning for a `checked` radio with no
	// `onChange`.
	const handleChange: ChangeEventHandler<HTMLInputElement> | undefined =
		resolvedReadOnly || resolvedChange
			? (event) => {
					if (resolvedReadOnly || event.nativeEvent.defaultPrevented) {
						const input = event.currentTarget

						input.checked = false

						event.preventDefault()

						if (input.name) {
							setTimeout(() => {
								const group = input.getRootNode() as ParentNode

								const selector = `input[type="radio"][name="${CSS.escape(input.name)}"]:checked`

								for (const radio of group.querySelectorAll<HTMLInputElement>(selector)) {
									radio.checked = true
								}
							})
						}

						return
					}

					resolvedChange?.(event)
				}
			: undefined

	return {
		disabled: resolvedDisabled,
		checked: resolvedChecked,
		// A radio of a group that holds a value is controlled, so it drops a
		// `defaultChecked`, which React refuses beside `checked`.
		defaultChecked: selection ? undefined : defaultChecked,
		resetRef: selection?.resetRef,
		inputProps: {
			id: resolvedId,
			name: name ?? selection?.name,
			value,
			disabled: resolvedDisabled,
			required: resolvedRequired,
			onChange: handleChange,
			'data-readonly': dataAttr(resolvedReadOnly),
			'aria-labelledby': resolvedLabelledBy,
			'aria-describedby': resolvedDescribedBy,
			...validation,
		},
	}
}
