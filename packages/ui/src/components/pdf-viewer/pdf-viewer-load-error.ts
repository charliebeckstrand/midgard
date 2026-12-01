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
 * the request got no response.
 *
 * @remarks The message stays the English text that `onError` gave before, so a consumer that
 * reads it sees no change. The viewer reads the status, not the message.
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

/** What {@link pdfLoadFailure} reads from an error. @internal */
export type PdfLoadFailure = {
	reason: PdfLoadReason
	/** The HTTP status of the response, where the server sent one. */
	status: number | null
}

/**
 * Reads why a load failed from its error.
 *
 * @remarks The check reads the `name` of a pdf.js exception, not its class. The viewer loads
 * pdf.js only when a document opens, and a check by class would pull pdf.js into this chunk.
 * @internal
 */
export function pdfLoadFailure(error: Error): PdfLoadFailure {
	if (error instanceof PdfFetchError) {
		const { status } = error

		if (status === null) return { reason: 'network', status }

		if (status === 404 || status === 410) return { reason: 'missing', status }

		if (status === 401 || status === 403) return { reason: 'denied', status }

		if (status >= 500) return { reason: 'server', status }

		return { reason: 'unknown', status }
	}

	if (error.name === 'InvalidPDFException') return { reason: 'invalid', status: null }

	if (error.name === 'PasswordException') return { reason: 'locked', status: null }

	return { reason: 'unknown', status: null }
}
