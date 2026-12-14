'use client'

import { useCallback, useState } from 'react'
import type { ChatCitation } from './engine/chat-content/types'
import { canSubmitDraft, draftCitations, draftContent } from './engine/chat-draft/content'
import { rebaseCitations } from './engine/chat-draft/rebase'

/** Options for {@link useChatDraft}. */
export type ChatDraftOptions = {
	/**
	 * Fires when {@link ChatDraft.submit} runs on a draft that holds text or an
	 * attachment, with the trimmed draft. `citations` address the trimmed text,
	 * so give both to `send` of `useChatSend`.
	 *
	 * @remarks
	 * With attachments and no text, `value` is `''`. The app sends the files,
	 * because `send` of `useChatSend` does nothing for empty content.
	 */
	onSubmit?: (value: string, citations: readonly ChatCitation[]) => void
	/** Seed value for the composer. @defaultValue `''` */
	defaultValue?: string
	/**
	 * The files that the app holds for the draft. Give the same list to the
	 * `attachments.value` of `ChatPrompt`. A draft with an attachment can submit with
	 * no text, as the send button of `ChatPrompt` can.
	 * @defaultValue `[]`
	 */
	attachments?: readonly File[]
}

/** Return shape of {@link useChatDraft}. */
export type ChatDraft = {
	/** Current draft text. */
	value: string
	/**
	 * The citations of the draft: phrases of `value` that the app or a picker
	 * constructed, such as a dataset that scopes the question. Each one
	 * addresses `value` by offset. Give them to the `citations` of `ChatPrompt`.
	 */
	citations: readonly ChatCitation[]
	/**
	 * Replaces the draft (wire to a composer's `onValueChange`).
	 *
	 * @remarks
	 * With `citations`, the draft takes them as they are. `ChatPrompt` gives
	 * them, because it reads the caret of the change. With no `citations`, the
	 * draft moves its own citations across the change, and a citation that the
	 * change touches dissolves into prose. Pass a value and its citations to
	 * seed a scoped question, such as from an "Ask about this" button.
	 */
	setValue: (value: string, citations?: readonly ChatCitation[]) => void
	/** Clears the draft and its citations. */
	clear: () => void
	/**
	 * Trims, guards against a draft with no text and no attachment, invokes
	 * `onSubmit`, then clears the text and its citations.
	 */
	submit: () => void
	/** Whether the draft can send: the trimmed text is not empty, or an attachment is present. */
	canSubmit: boolean
}

/** The state of a draft: its text and the citations that address it. @internal */
type DraftState = { value: string; citations: readonly ChatCitation[] }

const EMPTY_DRAFT: DraftState = { value: '', citations: [] }

/**
 * Owns a chat composer's draft text, its citations, and its submit lifecycle.
 *
 * @remarks
 * Pairs with `ChatPrompt`: `value`, `citations`, and `setValue` drive the
 * textarea, and `submit` handles send. A draft with no attachment and only
 * whitespace does not submit. A successful `submit` clears the field so the
 * composer is ready for the next message. The app owns the attachments, and
 * clears them in `onSubmit`.
 *
 * The text and its citations are one state, so a change of the text and the
 * move of its citations cannot come apart.
 *
 * @param options - See {@link ChatDraftOptions}.
 * @returns See {@link ChatDraft}.
 */
export function useChatDraft({
	onSubmit,
	defaultValue = '',
	attachments,
}: ChatDraftOptions = {}): ChatDraft {
	const [draft, setDraft] = useState<DraftState>(() => ({ value: defaultValue, citations: [] }))

	const setValue = useCallback((value: string, citations?: readonly ChatCitation[]) => {
		setDraft((prev) => ({
			value,
			citations: citations ?? rebaseCitations(prev.value, value, prev.citations),
		}))
	}, [])

	const clear = useCallback(() => setDraft(EMPTY_DRAFT), [])

	const submit = useCallback(() => {
		if (!canSubmitDraft(draft.value, attachments)) return

		onSubmit?.(draftContent(draft.value), draftCitations(draft.value, draft.citations))

		setDraft(EMPTY_DRAFT)
	}, [draft, attachments, onSubmit])

	return {
		value: draft.value,
		citations: draft.citations,
		setValue,
		clear,
		submit,
		canSubmit: canSubmitDraft(draft.value, attachments),
	}
}
