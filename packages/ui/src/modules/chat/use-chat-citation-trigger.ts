'use client'

import type { FocusEvent, MouseEvent } from 'react'
import { useMemo, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { lastInput } from '../../utilities/last-input'
import type { ChatCitation } from './engine/chat-content/types'

/**
 * One input that shows a citation. `'click'` toggles the cited citation on a
 * press. `'hover'` previews the citation while the pointer or the keyboard
 * focus is on it.
 */
export type ChatCitationTriggerInput = 'click' | 'hover'

/**
 * The inputs that show a citation: one input, or a list of them. With
 * `['hover', 'click']`, a hover or a focus previews the citation, and a press
 * cites it.
 */
export type ChatCitationTrigger =
	ChatCitationTriggerInput | readonly [ChatCitationTriggerInput, ...ChatCitationTriggerInput[]]

/**
 * The inputs of a trigger as one value, so that a memo can list it.
 * `'hover-click'` is a hover that previews and a press that cites.
 *
 * @internal
 */
export type ChatCitationMode = 'click' | 'hover' | 'hover-click'

/**
 * Reads the mode of a trigger. A list with no input takes the click default.
 *
 * @internal
 */
export function toCitationMode(trigger: ChatCitationTrigger): ChatCitationMode {
	if (typeof trigger === 'string') return trigger

	const hover = trigger.includes('hover')

	if (!hover) return 'click'

	return trigger.includes('click') ? 'hover-click' : 'hover'
}

/** The input that holds a preview. */
type PreviewSource = 'pointer' | 'focus'

/** The calls that the pieces of a citation make. @internal */
export type ChatCitationActions = {
	/** Previews `citation` for a source, in place of the citation that the source held. */
	preview: (citation: ChatCitation, source: PreviewSource) => void
	/**
	 * Takes `citation` from a source. The citation that the other source holds
	 * then shows. The preview ends when no source holds one.
	 */
	unpreview: (citation: ChatCitation, source: PreviewSource) => void
	/** Ends the preview of the citation `id`, as Escape or an unmount does. */
	dismiss: (id: string) => void
	/**
	 * Ends a preview, and sends `null` through `onCitedChange` when a citation
	 * is cited, as Escape does. Returns `false` when it had nothing to clear, so
	 * that Escape can go on to the surface that holds the chat.
	 */
	clear: () => boolean
	/**
	 * A click, a tap, Enter, or Space on `citation`. `canHover` is true for a
	 * press from a pointer that can hover, such as a mouse. It is false for a
	 * tap, a key, or a click from assistive technology.
	 */
	press: (citation: ChatCitation, canHover: boolean) => void
}

/**
 * Whether a focus previews a citation. A keyboard focus previews it. The focus
 * that a click or a tap gives the span does not, as the focus ring does not
 * show for it.
 *
 * @internal
 */
export function focusPreviews(event: FocusEvent<HTMLElement>): boolean {
	if (lastInput() === 'touch') return false

	try {
		return event.currentTarget.matches(':focus-visible')
	} catch {
		return true
	}
}

/**
 * Whether a click comes from a pointer that can hover. A tap cannot hover. A
 * click from assistive technology, such as a screen reader in browse mode or
 * voice control, has no press count, and no pointer is on the citation.
 *
 * @internal
 */
export function clickCanHover(event: MouseEvent<HTMLElement>): boolean {
	return event.detail !== 0 && lastInput() !== 'touch'
}

/**
 * The trigger logic of {@link ChatCitationProvider}. A press toggles `cited`
 * through `onCitedChange`. A hover or a keyboard focus sends a preview through
 * `onPreviewChange`, and never changes `cited`.
 *
 * The pointer and the keyboard focus each hold one citation, and the later one
 * shows. So a pointer that leaves a citation gives the preview back to the
 * citation that has the keyboard focus. The hook keeps both in a ref, because
 * two pointer events can come before a render.
 *
 * Escape clears both, as the Clear control of a view clears `cited`. The focus
 * stays on the citation.
 *
 * @internal
 */
export function useChatCitationTrigger(
	trigger: ChatCitationMode,
	cited: ChatCitation | null,
	onCitedChange: (citation: ChatCitation | null) => void,
	onPreviewChange: ((citation: ChatCitation | null) => void) | undefined,
): ChatCitationActions {
	// The citation that each source holds, in the order that they came. The last
	// one shows.
	const heldRef = useRef(new Map<PreviewSource, ChatCitation>())

	const shownRef = useRef<ChatCitation | null>(null)

	// Reports the citation that shows after a change of `heldRef`.
	const report = useStableEvent(() => {
		const next = [...heldRef.current.values()].at(-1) ?? null

		if (next?.id === shownRef.current?.id) return

		shownRef.current = next

		onPreviewChange?.(next)
	})

	const preview = useStableEvent((citation: ChatCitation, source: PreviewSource) => {
		if (trigger === 'click') return

		heldRef.current.set(source, citation)

		report()
	})

	const unpreview = useStableEvent((citation: ChatCitation, source: PreviewSource) => {
		if (heldRef.current.get(source)?.id === citation.id) heldRef.current.delete(source)

		report()
	})

	const dismiss = useStableEvent((id: string) => {
		for (const [source, held] of heldRef.current) {
			if (held.id === id) heldRef.current.delete(source)
		}

		report()
	})

	const clear = useStableEvent((): boolean => {
		const previewing = shownRef.current !== null

		heldRef.current.clear()

		report()

		if (cited !== null) onCitedChange(null)

		return previewing || cited !== null
	})

	const press = useStableEvent((citation: ChatCitation, canHover: boolean) => {
		// A pointer that can hover already shows the preview, so its press does
		// nothing with a hover trigger. A tap, a key, and a click from assistive
		// technology cannot hover, so they toggle the citation in each mode. A
		// citation is then a toggle button that a press changes.
		if (trigger === 'hover' && canHover) return

		onCitedChange(cited?.id === citation.id ? null : citation)
	})

	return useMemo(
		() => ({ preview, unpreview, dismiss, clear, press }),
		[preview, unpreview, dismiss, clear, press],
	)
}
