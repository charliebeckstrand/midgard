/** What {@link shareLink} did: the share sheet had the link, the clipboard has it, or neither took it. */
export type ShareOutcome = 'shared' | 'copied' | 'failed'

/**
 * Gives `url` to the share sheet of the device, or to the clipboard where the
 * browser has no sheet. Call it in the event handler of a press, because the
 * browser allows both only then. A sheet that the reader closes had the link.
 */
export async function shareLink(url: string): Promise<ShareOutcome> {
	if (navigator.canShare?.({ url })) {
		try {
			await navigator.share({ url })

			return 'shared'
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return 'shared'
		}
	}

	try {
		await navigator.clipboard.writeText(url)

		return 'copied'
	} catch {
		return 'failed'
	}
}
