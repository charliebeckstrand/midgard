import type { IntlShape, MessageSet } from 'ui/primitives/intl'
import { defineMessages } from 'ui/primitives/intl'

/** The values of each validation message, by key. @internal */
type Values = {
	email: Record<never, never>
	minLength: { min: number }
	passwordMismatch: Record<never, never>
}

/**
 * The messages of the field validators, in the language of the reader. A form
 * gives {@link matches} the `passwordMismatch` message, because the message
 * names the field that the value must match.
 *
 * @internal
 */
export const validationMessages: MessageSet<Values> = defineMessages<Values>({
	email: {
		id: 'shared.validation.email',
		defaultMessage: 'Enter a valid email address.',
		description: 'The error of an email field that does not hold an email address.',
	},
	minLength: {
		id: 'shared.validation.minLength',
		defaultMessage:
			'{min, plural, one {Enter at least # character.} other {Enter at least # characters.}}',
		description: 'The error of a field that is too short. The min is the shortest length.',
	},
	passwordMismatch: {
		id: 'shared.validation.passwordMismatch',
		defaultMessage: 'Enter the same password again.',
		description: 'The error of the field that repeats the password, when the two differ.',
	},
})

/**
 * Field validator: returns an error message, or `undefined` when the value passes.
 *
 * @internal
 * @remarks Receives the field value and the full form values (for cross-field rules).
 */
export type Validator = (value: string, values: Record<string, string>) => string | undefined

/**
 * Validator factory: fails when the value isn't a plausible email address.
 *
 * @internal
 * @param intl - Formats the default message in the language of the reader.
 * @param message - Error message on failure. Defaults to `'Enter a valid email address.'`, in the language of the reader.
 */
export const email =
	(intl: IntlShape, message?: string): Validator =>
	(value) =>
		/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
			? undefined
			: (message ?? intl.formatMessage(validationMessages.email))

/**
 * Validator factory: fails when the value is shorter than `min` characters.
 *
 * @internal
 * @param intl - Formats the default message in the language of the reader.
 * @param min - Minimum length, inclusive.
 * @param message - Error message on failure. Defaults to `` `Enter at least ${min} characters.` ``, in the language of the reader.
 */
export const minLength =
	(intl: IntlShape, min: number, message?: string): Validator =>
	(value) =>
		value.length >= min
			? undefined
			: (message ?? intl.formatMessage(validationMessages.minLength, { min }))

/**
 * Validator factory: fails when the value differs from another field's value.
 *
 * @internal
 * @param field - Name of the sibling field to compare against (such as `password`).
 * @param message - Error message on failure, such as the formatted `passwordMismatch` of {@link validationMessages}.
 */
export const matches =
	(field: string, message: string): Validator =>
	(value, values) =>
		value === values[field] ? undefined : message

/** The fewest characters that a new password can have. The gateway takes 8 to 128. @internal */
const PASSWORD_MIN_LENGTH = 8

/**
 * The rules of a new password and of the field that repeats it. The register
 * form and the reset form take the same rules from here. An empty field is not
 * their concern, because each control is `required`.
 *
 * @internal
 * @param intl - Formats the messages in the language of the reader.
 * @returns The validators of the `password` and `confirmPassword` fields.
 */
export function newPasswordRules(intl: IntlShape) {
	return {
		password: minLength(intl, PASSWORD_MIN_LENGTH),
		confirmPassword: matches('password', intl.formatMessage(validationMessages.passwordMismatch)),
	}
}
