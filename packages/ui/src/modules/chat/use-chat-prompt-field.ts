'use client'

import { useComposedRefs } from 'motion/react'
import type { ChangeEvent, KeyboardEvent, Ref, RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { isComposing } from '../../utilities/is-composing'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import type { WysiwygBlock, WysiwygHandle } from '../wysiwyg/types'
import type { ChatCitation } from './engine/chat-content/types'
import type { DraftHistory } from './engine/chat-draft/history'
import { EMPTY_HISTORY, historyStep, recordDraft, stepDraft } from './engine/chat-draft/history'
import { rebaseCitations } from './engine/chat-draft/rebase'
import type { ChatPromptSource } from './types'
import type { PickerDraft, PickerKeyEvent } from './use-chat-prompt-picker'
import { useChatPromptPicker } from './use-chat-prompt-picker'
import { useTextareaPickerField } from './use-chat-textarea-picker-field'
import { useWysiwygPickerField } from './use-chat-wysiwyg-picker-field'

/** Options for {@link useChatPromptField}. @internal */
type ChatPromptFieldOptions = {
	/** Whether the field is the Wysiwyg. Otherwise it is the textarea. */
	formatted: boolean
	value: string
	citations: readonly ChatCitation[]
	sources: readonly ChatPromptSource[] | undefined
	onValueChange: (value: string, citations: readonly ChatCitation[]) => void
	/** Fires on Enter without Shift, outside an IME composition, when no picker takes the key. */
	onEnter: () => void
	/** Fires on Escape while no picker is open. The press is consumed. */
	onEscape: (() => void) | undefined
	/** The `ref` of the composer: the textarea, or the handle of the Wysiwyg. */
	ref: Ref<HTMLTextAreaElement | WysiwygHandle<ChatCitation>> | undefined
}

/** What {@link useChatPromptField} gives. @internal */
type ChatPromptField = {
	picker: ReturnType<typeof useChatPromptPicker>
	/** Gives the focus to the field through `focusFromInput`, or through the handle of the Wysiwyg. */
	focus: () => void
	/** The element that takes the focus: the textarea, or the editable element of the Wysiwyg. */
	element: () => HTMLElement | null
	/** The props of the textarea. */
	textarea: {
		ref: Ref<HTMLTextAreaElement>
		onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
		onSelect: (event: { currentTarget: HTMLTextAreaElement }) => void
		onFocus: (event: { currentTarget: HTMLTextAreaElement }) => void
		onBlur: () => void
		onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
	}
	/** The props of the Wysiwyg. */
	wysiwyg: {
		ref: Ref<WysiwygHandle<ChatCitation>>
		ranges: readonly ChatCitation[]
		onValueChange: (value: string, citations: readonly ChatCitation[]) => void
		onEnter: () => void
		onKeyDown: (event: PickerKeyEvent) => void
		onSelectionChange: (block: WysiwygBlock | null) => void
	}
}

/**
 * The field of a ChatPrompt: the textarea, or the Wysiwyg while `formatted`.
 * The hook picks the engine one time, and the composer then reads no mode. Each
 * engine gets its picker field ({@link useTextareaPickerField},
 * {@link useWysiwygPickerField}), its whole-citation delete, and its keys. The
 * textarea also gets the draft history that brings back the citations on an
 * undo or a redo of the browser. The Wysiwyg keeps the citations in its own
 * undo history, so it records none.
 *
 * @remarks Both engines hold their hooks in each render, so a change of
 * `formatted` keeps the order of the hooks. Only the engine of the mode feeds
 * the picker.
 *
 * @returns The picker, `focus` for the field of the mode, its `element`, and the
 *   props of each field. The composer renders the element of its mode.
 * @internal
 */
export function useChatPromptField({
	formatted,
	value,
	citations,
	sources,
	onValueChange,
	onEnter,
	onEscape,
	ref,
}: ChatPromptFieldOptions): ChatPromptField {
	const textareaRef = useRef<HTMLTextAreaElement>(null)

	const wysiwygRef = useRef<WysiwygHandle<ChatCitation>>(null)

	// The field that has the focus calls: the textarea, or the handle of the Wysiwyg.
	const fieldRef = useRef<HTMLTextAreaElement | WysiwygHandle<ChatCitation>>(null)

	const setTextareaRefs = useComposedRefs(textareaRef, fieldRef, ref)

	const setWysiwygRefs = useComposedRefs(wysiwygRef, fieldRef, ref)

	// Each draft that the textarea showed, in order, so that an undo or a redo of
	// the browser brings back the citations of the draft that it goes to.
	const historyRef = useRef<DraftHistory>(EMPTY_HISTORY)

	useLayoutEffect(() => {
		historyRef.current = formatted
			? EMPTY_HISTORY
			: recordDraft(historyRef.current, { value, citations })
	}, [formatted, value, citations])

	const textareaField = useTextareaPickerField({
		enabled: Boolean(sources?.length),
		value,
		citations,
		textareaRef,
		onValueChange,
	})

	const wysiwygField = useWysiwygPickerField({ citations, handleRef: wysiwygRef })

	const { keyDraft } = wysiwygField

	const picker = useChatPromptPicker({
		sources,
		field: formatted ? wysiwygField.field : textareaField.field,
	})

	const { onKeyDown: pickerKeyDown } = picker

	// The open picker takes its keys first: Enter chooses and does not send. An
	// open picker closes on Escape through its own dismissal, so `onEscape` takes
	// the key only while the picker is closed.
	const takeKey = useCallback(
		(event: PickerKeyEvent): boolean =>
			pickerKeyDown(event) || takeEscape(event, onEscape, picker.open),
		[pickerKeyDown, onEscape, picker.open],
	)

	const focus = useCallback(() => {
		const field = fieldRef.current

		if (field instanceof HTMLTextAreaElement) focusFromInput(field)
		// biome-ignore lint/plugin/no-bare-focus-call: the call goes to the handle of the Wysiwyg, whose own focus goes through `focusFromInput` or ProseMirror
		else field?.focus()
	}, [])

	const element = useCallback(() => {
		const field = fieldRef.current

		return field instanceof HTMLTextAreaElement ? field : (field?.element ?? null)
	}, [])

	const onTextareaKeyDown = useCallback(
		(event: KeyboardEvent<HTMLTextAreaElement>) => {
			if (takeKey(event)) return

			deleteWholeCitation(event, citations)

			if (event.key !== 'Enter' || event.shiftKey || isComposing(event)) return

			event.preventDefault()

			onEnter()
		},
		[onEnter, takeKey, citations],
	)

	// The formatted field has no native delete to select for, so it removes the
	// span through its handle, as one step of its undo history.
	const onWysiwygKeyDown = useCallback(
		(event: PickerKeyEvent) => {
			if (takeKey(event)) return

			const span = wholeCitation(event, keyDraft())

			if (!span) return

			event.preventDefault()

			wysiwygRef.current?.replace(span.start, span.end, '')
		},
		[takeKey, keyDraft],
	)

	const textarea = {
		ref: setTextareaRefs,
		onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
			const next = event.target.value

			onValueChange(
				next,
				recallOnHistory(event, historyRef) ??
					rebaseCitations(value, next, citations, event.target.selectionEnd),
			)

			textareaField.track(event.target)
		},
		onSelect: (event: { currentTarget: HTMLTextAreaElement }) =>
			textareaField.track(event.currentTarget),
		onFocus: (event: { currentTarget: HTMLTextAreaElement }) =>
			textareaField.track(event.currentTarget),
		onBlur: textareaField.forget,
		onKeyDown: onTextareaKeyDown,
	}

	const wysiwyg = {
		ref: setWysiwygRefs,
		ranges: citations,
		onValueChange,
		onEnter,
		onKeyDown: onWysiwygKeyDown,
		onSelectionChange: wysiwygField.onSelectionChange,
	}

	return { picker, focus, element, textarea, wysiwyg }
}

/**
 * The citations that an undo or a redo of the browser brings back, or
 * `undefined` for any other change, which the rebase handles. A step moves the
 * cursor of the history to the draft that it goes to. Only an undo or a redo
 * reads the history, so typed text never makes a citation.
 *
 * @internal
 */
function recallOnHistory(
	event: ChangeEvent<HTMLTextAreaElement>,
	historyRef: RefObject<DraftHistory>,
): readonly ChatCitation[] | undefined {
	const step = historyStep((event.nativeEvent as Partial<InputEvent>).inputType)

	if (!step) return undefined

	const found = stepDraft(historyRef.current, event.target.value, step)

	if (!found) return undefined

	historyRef.current = found.history

	return found.citations
}

/**
 * Calls `onEscape` on an Escape outside an IME composition while no picker is
 * open, and consumes the press, so an enclosing dialog does not close on it.
 *
 * @internal
 * @returns Whether it took the key.
 */
function takeEscape(
	event: PickerKeyEvent,
	onEscape: (() => void) | undefined,
	pickerOpen: boolean,
): boolean {
	if (event.key !== 'Escape' || !onEscape || pickerOpen || isComposing(event)) return false

	event.preventDefault()

	onEscape()

	return true
}

/**
 * The span that a Delete at the start of a citation removes: all of the
 * citation, as it came in as one choice. Each field removes the span as one
 * step of its undo history.
 *
 * A choice puts a space after the quote. The span also holds that space when
 * whitespace or the start of the draft is before the citation. Thus
 * `a @X b` becomes `a b`, and no double space stays. A citation with a word
 * directly before it keeps the space, so the two words do not join.
 *
 * @internal
 * @returns The span, or `null` for another key or a caret at no citation.
 */
function wholeCitation(
	event: PickerKeyEvent,
	draft: Omit<PickerDraft, 'leading'> | null,
): { start: number; end: number } | null {
	// A Backspace deletes one character, and the picker opens again at the trigger.
	if (event.key !== 'Delete' || !draft) return null

	if (hasBrowserModifier(event) || event.shiftKey || isComposing(event)) return null

	const { value, caret, citations } = draft

	const citation = citations.find((c) => c.start === caret)

	if (!citation) return null

	const before = value[citation.start - 1]

	const spaced = value[citation.end] === ' ' && (before === undefined || /\s/.test(before))

	return { start: citation.start, end: spaced ? citation.end + 1 : citation.end }
}

/**
 * Deletes a whole citation of the textarea ({@link wholeCitation}). The
 * handler selects the citation, and the native delete then removes the
 * selection, so the delete is on the undo stack of the browser.
 *
 * @internal
 */
function deleteWholeCitation(
	event: KeyboardEvent<HTMLTextAreaElement>,
	citations: readonly ChatCitation[],
): void {
	const { value, selectionStart, selectionEnd } = event.currentTarget

	const draft = selectionStart === selectionEnd ? { value, caret: selectionStart, citations } : null

	const span = wholeCitation(event, draft)

	if (span) event.currentTarget.setSelectionRange(span.start, span.end)
}
