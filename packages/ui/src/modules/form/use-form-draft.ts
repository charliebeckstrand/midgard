'use client'

import { useLayoutEffect } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { FormStore } from '../../primitives/form/context'
import { useFormActions, useFormStoreHandle } from '../../primitives/form/context'
import { readField } from '../../primitives/form/form-path'
import { decodeDraft, encodeDraft } from './engine/form-draft'
import { hasRow, writeField } from './engine/form-rows'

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
 * when the form has no unsaved edit any more.
 *
 * @returns The function that stops it.
 */
function keepDraft(store: FormStore, key: string, keeps: (field: string) => boolean): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined

	let seen = store.getState().values

	let seenUnread = store.getUnread()

	// A form is clean until the restore commits, so only a change from unsaved
	// to saved deletes a draft.
	let unsaved = store.isUnsaved()

	const flush = () => {
		if (timer === undefined) return

		clearTimeout(timer)

		timer = undefined

		const { values: held, dirtyFields } = store.getState()

		// Text that a control cannot read leaves its field empty. The reader did not
		// clear the field, so the draft holds the last value. A hidden control keeps
		// its text when another part of the form writes the field or removes its
		// row, and the form then no longer needs the last value.
		const values = store
			.getUnread()
			.filter(({ name }) => hasRow(held, name) && readField(held, name) === undefined)
			.reduce((read, { name, last }) => writeField(read, name, last), held)

		// A name with no value in `values` is a path in a field, not a field.
		const fields = Object.keys(dirtyFields).filter((name) => name in values && keeps(name))

		writeDraft(key, encodeDraft(Object.fromEntries(fields.map((name) => [name, values[name]]))))
	}

	const unsubscribe = store.subscribe(() => {
		const { values } = store.getState()

		const unread = store.getUnread()

		if (!store.isUnsaved()) {
			clearTimeout(timer)

			timer = undefined

			if (unsaved) writeDraft(key, null)

			unsaved = false
		} else if (values !== seen || unread !== seenUnread || !unsaved) {
			clearTimeout(timer)

			timer = setTimeout(flush, WRITE_DELAY)

			unsaved = true
		}

		seen = values

		seenUnread = unread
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
 * @param onRestore - Runs after the mount puts a draft back.
 * @remarks The restore is in a layout effect. A form that mounts on the client
 * thus shows the edits in its first paint. A form in server markup shows them
 * after the hydration, because a server cannot read the storage.
 * @internal
 */
export function useFormDraft(
	name: string,
	omit: readonly string[] | undefined,
	onRestore: () => void,
): void {
	const store = useFormStoreHandle()

	const actions = useFormActions()

	const keeps = useStableEvent(
		(field: string) => !omit?.includes(field) && store?.isPrivate(field) !== true,
	)

	const reportRestore = useStableEvent(onRestore)

	useLayoutEffect(() => {
		if (!store || !actions) return

		const key = `ui.form-draft.${name}`

		const { values } = store.getState()

		// A save that the page did not see end can leave a draft that the record
		// already holds. Such a field has nothing to put back.
		const draft = Object.entries(readDraft(key) ?? {}).filter(
			([field, value]) =>
				keeps(field) && encodeDraft({ [field]: value }) !== encodeDraft({ [field]: values[field] }),
		)

		for (const [field, value] of draft) actions.setValue(field, value)

		if (draft.length > 0) reportRestore()
		else if (!store.isUnsaved()) writeDraft(key, null)

		return keepDraft(store, key, keeps)
	}, [store, actions, name, keeps, reportRestore])
}
