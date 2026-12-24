'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
import { noop } from '../../utilities/noop'
import { setNativeValue } from '../../utilities/set-native-value'

/**
 * Gives the form the edits that the reader made before the hydration.
 *
 * @param root - The `<form>`, or the `<fieldset>` of a part that holds its own
 * fields.
 * @remarks
 * The server HTML takes text and checks before React listens. React keeps them
 * in the DOM, but it calls no `onChange`, so the store does not hold them, and
 * the next render of the field erases them. After the hydration, the hook does
 * each such edit again through the events of the field. Thus each control reads
 * it as it reads a keystroke or a click. A field changed when it differs from
 * the default that the server HTML gave it. A form that only the client renders
 * does nothing here.
 *
 * Three edits stay lost. React itself puts back the text of a `<textarea>`
 * that the server HTML filled. A script cannot choose a file again. A field in
 * a `Suspense` boundary that hydrates after the form does not listen yet.
 *
 * A layout effect reads the fields, because the next render writes the default
 * over the text. The events wait for a microtask, so the commit is complete and
 * React renders each event at once. No event of the reader comes between the
 * two, so no newer edit is lost.
 * @internal
 */
export function useFormEarlyEdits(
	root: RefObject<HTMLFormElement | HTMLFieldSetElement | null>,
): void {
	const hydrated = useHydrated()

	useLayoutEffect(() => {
		if (hydrated) return

		const edits = Array.from(root.current?.elements ?? [])
			.filter((field) => isOwnField(field, root.current))
			.map(readEdit)

		queueMicrotask(() => {
			for (const repeat of edits) repeat()
		})
	}, [hydrated, root])
}

/** Whether `root` holds the value of the field. A `FormFilters` in a `Form` holds the values of its own fields. */
function isOwnField(field: Element, root: Element | null): boolean {
	const filters = field.closest('[data-slot="form-filters"]')

	return filters === null || filters === root
}

/** Reads the edit of a field. Gives the function that does the edit again, which does nothing for a field with no edit. */
function readEdit(field: Element): () => void {
	if (field instanceof HTMLTextAreaElement) return readText(field)

	if (!(field instanceof HTMLInputElement) || field.type === 'file') return noop

	return field.type === 'checkbox' || field.type === 'radio' ? readCheck(field) : readText(field)
}

/** Clicks a changed box again. The check of a radio clears its old radio, so only the checked one clicks. */
function readCheck(input: HTMLInputElement): () => void {
	const { checked, defaultChecked } = input

	if (checked === defaultChecked || (input.type === 'radio' && !checked)) return noop

	return () => {
		input.checked = defaultChecked

		input.click()
	}
}

/**
 * Writes changed text again. A focused field keeps its caret, when its type has
 * a text selection. A field that the reader left gets its blur too, so a
 * control ends the entry, such as the open menu of a Combobox.
 */
function readText(field: HTMLInputElement | HTMLTextAreaElement): () => void {
	const { value, defaultValue, selectionStart, selectionEnd } = field

	if (value === defaultValue) return noop

	return () => {
		const focused = document.activeElement === field

		// The write goes through the setter of React first, so its change tracker
		// holds the default and sees the text as new.
		field.value = defaultValue

		setNativeValue(field, value)

		// A type with no text selection, such as `email`, reads a null
		// `selectionStart`, and `setSelectionRange` throws on it.
		if (focused && selectionStart !== null) field.setSelectionRange(selectionStart, selectionEnd)

		field.dispatchEvent(new Event('input', { bubbles: true }))

		if (!focused) field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
	}
}
