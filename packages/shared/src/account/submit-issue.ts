import { RequestError } from '../auth'

/**
 * The issue that a form shows for a failed submit. A `400` of the gateway
 * refuses the value of `field`, so that field shows the message. Any other
 * error is about no field, so `FormError` shows it.
 */
export function submitIssue(error: Error, field?: string) {
	return field !== undefined && error instanceof RequestError && error.status === 400
		? { fieldErrors: { [field]: error.message } }
		: { formError: error.message }
}
