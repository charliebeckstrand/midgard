'use client'

import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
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
 * Two edits stay lost. React itself puts back the text of a `<textarea>` that
 * the server HTML filled. A script cannot choose a file again.
 *
 * The events wait for a microtask after the commit. React can then hydrate a
 * `Suspense` boundary that still waits, before the event reaches its field.
 * @internal
 */
export function useFormEarlyEdits(
	root: RefObject<HTMLFormElement | HTMLFieldSetElement | null>,
): void {
	const hydrated = useHydrated()

	useEffect(() => {
		if (hydrated) return

		queueMicrotask(() => {
			for (const field of root.current?.elements ?? []) {
				if (field instanceof HTMLTextAreaElement) repeatText(field)
				else if (field instanceof HTMLInputElement) repeatInput(field)
			}
		})
	}, [hydrated, root])
}

function repeatInput(input: HTMLInputElement) {
	if (input.type === 'checkbox' || input.type === 'radio') repeatCheck(input)
	else if (input.type !== 'file') repeatText(input)
}

/** Clicks a changed box again. The check of a radio clears its old radio, so only the checked one clicks. */
function repeatCheck(input: HTMLInputElement) {
	if (input.checked === input.defaultChecked) return

	if (input.type === 'radio' && !input.checked) return

	input.checked = input.defaultChecked

	input.click()
}

/**
 * Writes changed text again. A focused field keeps its caret, when its type has
 * a text selection. A field that the reader left gets its blur too, so a
 * control ends the entry, such as the open menu of a Combobox.
 */
function repeatText(field: HTMLInputElement | HTMLTextAreaElement) {
	const { value, defaultValue, selectionStart, selectionEnd } = field

	if (value === defaultValue) return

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
