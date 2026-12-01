'use client'

import { FileExclamationPoint } from 'lucide-react'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import { k } from '../../recipes/kata/pdf-viewer'
import { Button } from '../button'
import { type PdfLoadReason, pdfLoadFailure } from './pdf-viewer-load-error'
import { pdfViewerMessages } from './pdf-viewer-messages'

/** The message that says why a load failed, for each reason. @internal */
const REASON_MESSAGES = {
	missing: pdfViewerMessages.failedMissing,
	denied: pdfViewerMessages.failedDenied,
	server: pdfViewerMessages.failedServer,
	network: pdfViewerMessages.failedNetwork,
	invalid: pdfViewerMessages.failedInvalid,
	locked: pdfViewerMessages.failedLocked,
	unknown: pdfViewerMessages.failedUnknown,
} satisfies Record<PdfLoadReason, unknown>

/** The detail line: why the load failed, with the HTTP status where the server sent one. @internal */
function failureDetail(intl: IntlShape, error: Error): { reason: PdfLoadReason; detail: string } {
	const { reason, status } = pdfLoadFailure(error)

	const detail = intl.formatMessage(REASON_MESSAGES[reason])

	if (status === null) return { reason, detail }

	return {
		reason,
		detail: intl.formatMessage(pdfViewerMessages.failedWithStatus, {
			detail,
			// A code that names the failure, not a quantity, so it takes no number format.
			status: String(status),
		}),
	}
}

/** Props for {@link PdfViewerLoadFailure}. @internal */
type PdfViewerLoadFailureProps = {
	error: Error
	/** The `src` of the document, for the link that opens it in a new tab. */
	src: string | undefined
	/** Loads the document again, or `null` where the failure cannot retry. */
	retry: (() => void) | null
	/** True while a retry runs. The Retry button then shows that it is busy. */
	retrying: boolean
}

/**
 * The state of a load that failed. It fills the frame of the page, in the place of the page
 * that did not come: an icon, a title, the reason, and the actions.
 *
 * @remarks The title and the reason are in a `role="alert"`, so a screen reader speaks them
 * when the failure shows. The actions are outside it, so the alert does not read the names of
 * the buttons.
 *
 * The reason comes from the error ({@link pdfLoadFailure}), not from its English message. The
 * HTTP status follows the reason, for a reader who reports the failure.
 *
 * The Retry button stays while the retry runs, with a busy spinner, so the focus stays on
 * it. Where the request got no response, an Open file link opens the `src` in a new tab. A
 * request from the page can fail where a visit to the address works, for example where the
 * server sends no CORS headers.
 * @internal
 */
export function PdfViewerLoadFailure({ error, src, retry, retrying }: PdfViewerLoadFailureProps) {
	const intl = useIntl()

	const { reason, detail } = failureDetail(intl, error)

	const failure = k().viewport.page.failure

	const openable = reason === 'network' && !!src

	return (
		<div data-slot="pdf-viewer-load-failure" className={failure.base}>
			<Glyph icon={FileExclamationPoint} className={failure.icon} />
			<div role="alert" className={failure.message}>
				<p className={failure.title}>{intl.formatMessage(pdfViewerMessages.loadFailed)}</p>
				<p className={failure.detail}>{detail}</p>
			</div>
			{(retry || openable) && (
				<div className={failure.actions}>
					{retry && (
						<Button variant="outline" loading={retrying} onClick={retry}>
							{intl.formatMessage(pdfViewerMessages.retry)}
						</Button>
					)}
					{openable && (
						<Button variant="plain" href={src} target="_blank" rel="noopener noreferrer">
							{intl.formatMessage(pdfViewerMessages.openFile)}
						</Button>
					)}
				</div>
			)}
		</div>
	)
}
