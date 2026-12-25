/**
 * Tells whether the value of a field holds no answer. A control that is
 * `required` registers one with its form.
 *
 * @internal
 */
export type FormEmptyTest = (value: unknown) => boolean

/**
 * Whether a value is empty: no value, blank text, or an empty list. `0` and
 * `false` are answers, such as a "No" that the reader chose from a set.
 *
 * @internal
 */
export const isEmptyValue: FormEmptyTest = (value) => {
	if (typeof value === 'string') return value.trim() === ''

	return value === undefined || value === null || (Array.isArray(value) && value.length === 0)
}

/**
 * Whether the value of a control is empty when a falsy value is no answer: the
 * `false` of an unticked checkbox or a switch that is off, and the `0` of a
 * rating with no star.
 *
 * @internal
 */
export const isUnset: FormEmptyTest = (value) => !value
