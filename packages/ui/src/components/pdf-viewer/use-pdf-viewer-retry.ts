import { useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/** Options for {@link usePdfViewerRetry}. @internal */
type PdfViewerRetryOptions = {
	/** The `src` that the viewer loads, or `undefined` where it loads none. */
	src: string | undefined
	/** True while a load of `src` runs. */
	loading: boolean
	/** The failure that the document cache publishes for `src`. */
	error: Error | null
	/** True once the document opened, with a slot for each page. */
	opened: boolean
	/** Starts a new load of `src`. */
	reload: () => void
	/** Runs before each retry, so the viewer can report the next settle again. */
	onRetry: () => void
}

/** What {@link usePdfViewerRetry} returns. @internal */
type PdfViewerRetryResult = {
	/** The failure to show: the failure of the cache, or the failure that a running retry replaces. */
	error: Error | null
	/** Loads `src` again, or `null` where there is nothing to retry. */
	retry: (() => void) | null
	/** True while a retry runs. */
	retrying: boolean
}

/**
 * Lets the reader load a `src` again after a failure before the document opened.
 *
 * @remarks A retry publishes a snapshot with no error at once. Without a hold, the failure
 * state goes, and the Retry button that the reader pressed goes with it, so the focus drops to
 * the body. The hook keeps the failure that the retry replaces until the retry settles, so the
 * failure state stays with its button busy.
 *
 * A document that opened keeps its pages, and the cache does not load it again while a viewer
 * holds them, so a failure after the open has no retry. The control stays while a retry runs,
 * and a press then does nothing.
 * @internal
 */
export function usePdfViewerRetry({
	src,
	loading,
	error,
	opened,
	reload,
	onRetry,
}: PdfViewerRetryOptions): PdfViewerRetryResult {
	const [retried, setRetried] = useState<{ src: string; error: Error } | null>(null)

	// A retry that settled holds nothing.
	if (retried && !loading) setRetried(null)

	const held = retried && retried.src === src && loading ? retried.error : null

	const shown = error ?? held

	const retryLoad = useStableEvent(() => {
		if (!src || !error) return

		onRetry()

		setRetried({ src, error })

		reload()
	})

	return {
		error: shown,
		retry: src && shown && !opened ? retryLoad : null,
		retrying: !!held,
	}
}
