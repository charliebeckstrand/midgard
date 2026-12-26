'use client'

import { useEffect } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/**
 * Whether a paste at `target` is for the file upload at `root`. The form around
 * the root gives its pastes to it, and so does the panel around that form, which
 * takes the focus on a press on empty space. A paste in another file upload is
 * for that one, and a paste with no focus is for none.
 */
function takesPaste(root: HTMLElement, target: Element): boolean {
	const upload = target.closest('[data-slot="file-upload"]')

	if (upload) return upload === root

	const form = root.closest('form')

	if (!form || target === target.ownerDocument.body) return false

	return form.contains(target) || target.contains(form)
}

/**
 * Gives a paste in the form around `root` to `onPaste`, so the reader can
 * paste a picture with the focus on another field of the form.
 *
 * @remarks The listener is on the document, after the listeners of React. A
 * field that takes the paste itself, such as a composer, thus cancels it first,
 * and the hook leaves a canceled paste alone.
 *
 * @internal
 */
export function useFileUploadPaste(
	root: HTMLElement | null,
	onPaste: (event: ClipboardEvent) => void,
): void {
	const handlePaste = useStableEvent((event: ClipboardEvent) => {
		if (event.defaultPrevented || !root || !(event.target instanceof Element)) return

		if (takesPaste(root, event.target)) onPaste(event)
	})

	useEffect(() => {
		document.addEventListener('paste', handlePaste)

		return () => document.removeEventListener('paste', handlePaste)
	}, [handlePaste])
}
