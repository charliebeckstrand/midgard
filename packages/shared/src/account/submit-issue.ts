import { RequestError } from '../auth'

/**
 * The field whose value the gateway refuses. A name takes each `400`, for a
 * form with one field. A form with more fields gives the field of each `code`
 * of the gateway, such as `password_rejected`.
 */
export type RefusedField<Name extends string = string> = Name | Readonly<Record<string, Name>>

/** The field that an error is about, or `undefined` for an error about no field. */
function findField(error: Error, refused: RefusedField | undefined): string | undefined {
	if (!(error instanceof RequestError)) return undefined

	if (typeof refused === 'string') return error.status === 400 ? refused : undefined

	return error.code === undefined ? undefined : refused?.[error.code]
}

/**
 * The issue that a form shows for a failed submit. The field that the gateway
 * refuses shows the message. Any other error is about no field, so `FormError`
 * shows it.
 */
export function submitIssue(error: Error, refused?: RefusedField) {
	const field = findField(error, refused)

	return field === undefined
		? { formError: error.message }
		: { fieldErrors: { [field]: error.message } }
}
