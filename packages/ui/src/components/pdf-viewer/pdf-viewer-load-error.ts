/**
 * Why a `src` did not open, in the words that the viewer gives the reader. @internal
 *
 * - `missing`: the server has no file at the address (404, 410).
 * - `denied`: the server refused the reader access (401, 403).
 * - `server`: the server failed (5xx).
 * - `network`: the request got no response, for example offline or blocked by CORS.
 * - `invalid`: the response is not a PDF that pdf.js can read.
 * - `locked`: the PDF has a password.
 * - `unknown`: each other failure.
 */
export type PdfLoadReason =
	| 'missing'
	| 'denied'
	| 'server'
	| 'network'
	| 'invalid'
	| 'locked'
	| 'unknown'

/**
 * The failure of the fetch of a `src`, with the HTTP status of the response, or `null` where
 * the request got no response. The viewer reads the reason from the status.
 *
 * @remarks The message stays the English text that `onError` gave before, so a consumer that
 * reads it sees no change.
 * @internal
 */
export class PdfFetchError extends Error {
	readonly status: number | null

	constructor(status: number | null, options?: ErrorOptions) {
		super(status === null ? 'Failed to fetch PDF' : `Failed to fetch PDF (${status})`, options)

		this.name = 'PdfFetchError'

		this.status = status
	}
}

/**
 * Reads why a load failed from its error.
 *
 * @remarks The check reads the `name` of a pdf.js exception, not its class. The viewer loads
 * pdf.js only when a document opens, and a check by class would pull pdf.js into this chunk.
 * @internal
 */
export function pdfLoadReason(error: Error): PdfLoadReason {
	if (error instanceof PdfFetchError) {
		const { status } = error

		if (status === null) return 'network'

		if (status === 404 || status === 410) return 'missing'

		if (status === 401 || status === 403) return 'denied'

		if (status >= 500) return 'server'

		return 'unknown'
	}

	if (error.name === 'InvalidPDFException') return 'invalid'

	if (error.name === 'PasswordException') return 'locked'

	return 'unknown'
}
