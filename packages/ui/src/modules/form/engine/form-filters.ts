import type { FormStateValue } from '../../../primitives/form/context'
import { defineMessage } from '../../../primitives/intl/intl-messages'
import type { IntlShape } from '../../../primitives/intl/types'
import { sameValues } from '../../../utilities/same-values'

/** The announcement of the active count of a filter bar, such as "2 filters active". */
const activeFiltersMessage = defineMessage<{ count: number }>({
	id: 'ui.formFilters.active',
	defaultMessage: '{count, plural, one {# filter active} other {# filters active}}',
	description:
		'Spoken when a filter changes, with the count of the filters that hold a value, such as "2 filters active".',
})

/**
 * True when a field value counts as set: not `undefined`, `null`, `''`, or an
 * empty array.
 *
 * @remarks
 * An explicit `false` counts as set, so a Checkbox or Switch filter toggled off
 * stays in the payload and in the active count. This is deliberate, because an
 * explicit "no" is a filter. It reads against the rule that drops empty fields.
 *
 * @internal
 */
export function isFilterActive(value: unknown): boolean {
	if (value === undefined || value === null || value === '') return false

	if (Array.isArray(value) && value.length === 0) return false

	return true
}

/**
 * Writes one slot of a filter record. A value that is not set removes the key,
 * so the record holds only the active filters.
 *
 * @returns A new record. The argument does not change.
 * @internal
 */
export function writeFilter<T extends Record<string, unknown>>(
	record: T | undefined,
	name: string,
	value: unknown,
): T {
	const next: Record<string, unknown> = { ...record }

	if (isFilterActive(value)) {
		next[name] = value
	} else {
		delete next[name]
	}

	return next as T
}

/**
 * Counts the slots of a filter record that hold a set value.
 *
 * @internal
 */
export function countActiveFilters(record: Record<string, unknown>): number {
	return Object.values(record).filter(isFilterActive).length
}

/**
 * True when the clear action of a bar would change its record. `target` is the
 * record that a clear restores. The clear changes the record when a slot holds
 * a set value that `target` does not hold.
 *
 * @remarks
 * A slot that is not set in both records is the same slot. A set value matches
 * as a field of a `Form` matches its default ({@link sameValues}). So a list
 * that gets its default items back has nothing to clear.
 *
 * @internal
 */
export function hasFiltersToClear(
	record: Record<string, unknown>,
	target: Record<string, unknown> = {},
): boolean {
	const set = (value: unknown) => (isFilterActive(value) ? value : undefined)

	for (const name of new Set([...Object.keys(record), ...Object.keys(target)])) {
		if (!sameValues(set(record[name]), set(target[name]))) return true
	}

	return false
}

/**
 * The text that announces the active count of a filter bar.
 *
 * @internal
 */
export function formatActiveFilters(intl: IntlShape, count: number): string {
	return intl.formatMessage(activeFiltersMessage, { count })
}

// A filter has no validation, touch, or baseline, so these maps stay empty.
const NO_ERRORS: FormStateValue['errors'] = {}

const NO_FLAGS: Record<string, boolean> = {}

// A filter bar has no rows to change (`useFormList`).
const NO_ROW_KEYS: FormStateValue['rowKeys'] = {}

/**
 * The form state of a filter bar, from its record. A control in the bar binds
 * the slot that its `name` gives, as it binds a field of a `Form`. A filter has
 * no validation, touch, or baseline, so the bar is always valid and clean, and
 * it has no issue of the whole form.
 *
 * @internal
 */
export function filtersFormState(record: Record<string, unknown>): FormStateValue {
	return {
		values: record,
		errors: NO_ERRORS,
		touchedFields: NO_FLAGS,
		dirtyFields: NO_FLAGS,
		validatingFields: NO_FLAGS,
		dirty: false,
		valid: true,
		touched: false,
		validating: false,
		submitting: false,
		formError: null,
		rowKeys: NO_ROW_KEYS,
	}
}
