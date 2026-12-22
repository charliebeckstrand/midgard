'use client'

import { useEffect, useReducer, useState, useSyncExternalStore } from 'react'
import { useIntl } from '../../primitives/intl/context'
import type { GridEditingSession } from './context'
import { useGridEditingSession } from './context'
import type { EditorKind, GridDraftKey } from './engine/grid-edit/utilities'
import { COMMIT_REFUSED, NEW_ROW_KEY, cellKind, fieldValue } from './engine/grid-edit/utilities'
import { gridMessages } from './engine/grid-messages'
import type { GridColumn } from './types'

/**
 * The live value of one editor of a cell: in the table, in the new-row slot,
 * or in a field of the edit overlay. The session owns the draft, and the editor
 * reads it from the store: the value is the draft of the cell, else the value
 * of the row. Thus the editor always shows the value that will commit. A
 * discard shows the value of the row again, also where the editor stays open.
 *
 * @remarks `readEntry` gives the typed character of a type-to-edit entry. The
 * hook reads it once, as the editor mounts, because the entry clears after the
 * focus hand-off. The entry is an edit, so it stages like one, and it clears
 * the error of a refused commit. The hook stages it in an effect, not at the
 * entry, so a declined entry leaves no draft. The stage spends the entry, so
 * an effect that runs again does not stage it over a newer draft.
 *
 * A keystroke does not notify the store, because only this editor shows the
 * draft. The hook renders its own editor after each write.
 *
 * `refused` is the error of a commit that the consumer refused. The grid's own
 * refusal is a fixed English sentinel ({@link COMMIT_REFUSED}), so it shows in
 * the language of the reader. A refusal that the consumer wrote shows as it is.
 * `update` and `cancel` clear it.
 *
 * @internal
 */
export function useGridEditDraft<T>({
	rowKey,
	row,
	column,
	columnKind,
	readEntry,
	stageDraft,
	unstageDraft,
	readDraft,
}: {
	rowKey: GridDraftKey
	row: T
	column: GridColumn<T>
	/** The editor of a cell with no draft and no value. */
	columnKind: GridEditingSession['columnKind']
	/** Reads the typed entry of the cell, or `undefined` when no entry mounted the editor. */
	readEntry: () => unknown
} & Pick<GridEditingSession, 'stageDraft' | 'unstageDraft' | 'readDraft'>): {
	/** The value that the editor shows: the draft, else the value of the row. */
	draft: unknown
	/** The editor to infer. It stays the same while the cell has a draft (see {@link cellKind}). */
	kind: EditorKind
	/** Whether a commit of the cell is in flight. The store then takes no write to the cell. */
	pending: boolean
	refused: string | undefined
	/** Shows and stages a new value. */
	update: (next: unknown) => void
	/** Drops the draft, so the cell shows the value of the row again (Escape). */
	cancel: () => void
} {
	const intl = useIntl()

	const { subscribe } = useGridEditingSession().activeEditStore

	// The store changes a record in place, so each part of it has its own snapshot.
	const status = useSyncExternalStore(
		subscribe,
		() => readDraft(rowKey, column.id)?.status,
		() => undefined,
	)

	const value = useSyncExternalStore(
		subscribe,
		() => readDraft(rowKey, column.id)?.value,
		() => undefined,
	)

	const refusal = useSyncExternalStore(
		subscribe,
		() => readDraft(rowKey, column.id)?.error,
		() => undefined,
	)

	// The row of the new-row slot is made of its drafts, so it gives no value to
	// go back to.
	const seed = rowKey === NEW_ROW_KEY ? undefined : fieldValue(row, column)

	const readKind = () => cellKind(readDraft(rowKey, column.id), seed, column, columnKind)

	const kind = useSyncExternalStore(subscribe, readKind, readKind)

	const [, refresh] = useReducer((count: number) => count + 1, 0)

	// The typed entry until it stages.
	const [entry, setEntry] = useState(readEntry)

	useEffect(() => {
		if (entry === undefined) return

		stageDraft(rowKey, column.id, entry, row)

		setEntry(undefined)
	}, [entry, stageDraft, rowKey, column.id, row])

	const staged = status === undefined ? seed : value

	const draft = entry === undefined ? staged : entry

	const update = (next: unknown) => {
		// An inferred editor clears to `undefined`. Over a row that holds `null`,
		// that is no change.
		const cleared = next === undefined && seed === null && !column.editCell

		stageDraft(rowKey, column.id, cleared ? null : next, row)

		refresh()
	}

	const cancel = () => {
		unstageDraft(rowKey, column.id)

		refresh()
	}

	const refused =
		refusal === COMMIT_REFUSED ? intl.formatMessage(gridMessages.commitRefused) : refusal

	return {
		draft,
		kind,
		pending: status === 'pending',
		refused: entry === undefined ? refused : undefined,
		update,
		cancel,
	}
}
