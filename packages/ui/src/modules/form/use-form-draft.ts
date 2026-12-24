'use client'

import { useLayoutEffect, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { FormStore } from '../../primitives/form/context'
import { useFormActions, useFormStoreHandle } from '../../primitives/form/context'
import { decodeDraft, encodeDraft } from './engine/form-draft'

/** The wait between the last edit and the write of the draft, in milliseconds. */
const WRITE_DELAY = 300

// Storage throws when the browser blocks it or when it is full. The form then
// works with no draft.
function readText(key: string): string | null {
	try {
		return sessionStorage.getItem(key)
	} catch {
		return null
	}
}

/** Gives the fields of the stored draft, or `null` for no draft or for text that is not one. */
function readDraft(key: string): Record<string, unknown> | null {
	const text = readText(key)

	try {
		return text === null ? null : decodeDraft(text)
	} catch {
		return null
	}
}

function writeDraft(key: string, text: string | null) {
	try {
		if (text === null) sessionStorage.removeItem(key)
		else sessionStorage.setItem(key, text)
	} catch {}
}

/**
 * Keeps the draft of `store` under `key`: writes the edits after a pause, and
 * at once when the page hides or the caller stops it. It deletes the draft
 * and calls `onEnd` when the form has no unsaved edit any more.
 *
 * @returns The function that stops it.
 */
function keepDraft(
	store: FormStore,
	key: string,
	keeps: (field: string) => boolean,
	onEnd: () => void,
): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined

	let seen = store.getState().values

	// A form is clean until the restore commits, so only a change from unsaved
	// to saved deletes a draft.
	let unsaved = store.isUnsaved()

	const flush = () => {
		if (timer === undefined) return

		clearTimeout(timer)

		timer = undefined

		const { values, dirtyFields } = store.getState()

		// A name with no value in `values` is a path in a field, not a field.
		const fields = Object.keys(dirtyFields).filter((name) => name in values && keeps(name))

		writeDraft(key, encodeDraft(Object.fromEntries(fields.map((name) => [name, values[name]]))))
	}

	const unsubscribe = store.subscribe(() => {
		const { values } = store.getState()

		if (!store.isUnsaved()) {
			clearTimeout(timer)

			timer = undefined

			if (unsaved) {
				writeDraft(key, null)

				onEnd()
			}

			unsaved = false
		} else if (values !== seen || !unsaved) {
			clearTimeout(timer)

			timer = setTimeout(flush, WRITE_DELAY)

			unsaved = true
		}

		seen = values
	})

	const flushHidden = () => {
		if (document.visibilityState === 'hidden') flush()
	}

	window.addEventListener('pagehide', flush)

	document.addEventListener('visibilitychange', flushHidden)

	return () => {
		unsubscribe()

		window.removeEventListener('pagehide', flush)

		document.removeEventListener('visibilitychange', flushHidden)

		flush()

		if (!store.getState().submitting) return

		// The submit in flight can still save the values after the form is gone.
		// Its end is the next event of the store. A new form can write its own
		// draft under the key before that, and that draft stays.
		const left = readText(key)

		const stop = store.subscribe(() => {
			stop()

			if (!store.isUnsaved() && readText(key) === left) writeDraft(key, null)
		})
	}
}

/**
 * Stores the unsaved edits of the enclosing form in `sessionStorage`, and
 * writes them back into the form at mount.
 *
 * @param name - The name of the draft.
 * @param omit - The fields that the draft leaves out.
 * @returns Whether the form holds a draft that the mount put back.
 * @remarks The restore is in a layout effect. A form that mounts on the client
 * thus shows the edits in its first paint. A form in server markup shows them
 * after the hydration, because a server cannot read the storage.
 * @internal
 */
export function useFormDraft(name: string, omit: readonly string[] | undefined): boolean {
	const store = useFormStoreHandle()

	const actions = useFormActions()

	const [restored, setRestored] = useState(false)

	const keeps = useStableEvent(
		(field: string) => !omit?.includes(field) && store?.isPrivate(field) !== true,
	)

	useLayoutEffect(() => {
		if (!store || !actions) return

		const key = `ui.form-draft.${name}`

		const draft = Object.entries(readDraft(key) ?? {}).filter(([field]) => keeps(field))

		for (const [field, value] of draft) actions.setValue(field, value)

		setRestored(draft.length > 0)

		return keepDraft(store, key, keeps, () => setRestored(false))
	}, [store, actions, name, keeps])

	return restored
}
