import type { ValidationAttrs } from '../../utilities/validation-attrs'
import { useControl } from '../control/context'
import type { ControlPropsResult } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'

/** The identity of the field on the day listbox of a {@link Calendar}. @internal */
export type CalendarField = {
	/** The id of the listbox. Each day takes an id from it. */
	listboxId: string | undefined
	/** The Label of the Field, then the listbox itself. */
	labelledBy: string | undefined
	/** The description and the error of the Field. */
	describedBy: string | undefined
	/** The validation state of the field. */
	validation: ValidationAttrs | undefined
}

/**
 * Gives the day listbox of a calendar the identity of the field that the
 * calendar binds by `name`. A calendar with no `name`, such as the calendar of
 * a DatePicker, is not the control of a field. Its parent owns the state, and
 * the id of the Field stays on the control of the Field. The listbox then takes
 * only the `listboxId` of the parent.
 *
 * @internal
 */
export function useCalendarField(
	name: string | undefined,
	listboxId: string | undefined,
	control: ControlPropsResult,
): CalendarField {
	const field = useControl()

	const bound = name !== undefined

	// The day listbox of a bound calendar is the control of the field. It
	// registers its id under `name`, so an error summary links to it, and a
	// refused submit focuses the Tab stop of its days.
	const scope = useControlScope(name, listboxId ?? (bound ? control.id : undefined))

	if (!bound) {
		return { listboxId, labelledBy: undefined, describedBy: undefined, validation: undefined }
	}

	// A `<label for>` does not name a listbox. The Label of the Field names it
	// through `aria-labelledby`, and the reference to the listbox itself keeps
	// the month of its `aria-label`. The description and the error of the Field
	// describe it.
	return {
		listboxId: scope.id,
		labelledBy: field?.labelledBy ? `${field.labelledBy} ${scope.id}` : undefined,
		describedBy: control['aria-describedby'],
		validation: control.validation,
	}
}
