'use client'

import { useEffect, useState } from 'react'
import { useIntl } from '../../primitives/intl/context'
import type { GridEditingSession } from './context'
import type { GridDraftKey } from './engine/grid-edit/utilities'
import { COMMIT_REFUSED, fieldValue } from './engine/grid-edit/utilities'
import { gridMessages } from './engine/grid-messages'
import type { GridColumn } from './types'

/**
 * The live value of one editor of a cell: in the table, in the new-row slot,
 * or in a field of the edit overlay. The value starts as the typed entry, else
 * as the staged draft of the cell, else as the value of the row. The session
 * owns the draft, so an editor that mounts again shows the value that will
 * commit, not the value of the row.
 *
 * @remarks `readEntry` gives the typed character of a type-to-edit entry. The
 * hook reads it once, as the editor mounts, because the entry clears after the
 * focus hand-off. The entry is an edit, so it stages like one, and it clears
 * the error of a refused commit. The hook stages it in an effect, not at the
 * entry, so a declined entry leaves no draft. The stage reads the row that the
 * editor mounted with, so a new row object from the consumer does not stage
 * the entry a second time.
 *
 * `refused` is the error of a commit that the consumer refused, read once as
 * the editor mounts. The grid's own refusal is a fixed English sentinel
 * ({@link COMMIT_REFUSED}), so it shows in the language of the reader. A
 * refusal that the consumer wrote shows as it is. `update` and `cancel` clear
 * it.
 *
 * @internal
 */
export function useGridEditDraft<T>({
	rowKey,
	row,
	column,
	readEntry,
	stageDraft,
	unstageDraft,
	readDraft,
}: {
	rowKey: GridDraftKey
	row: T
	column: GridColumn<T>
	/** Reads the typed entry of the cell, or `undefined` when no entry mounted the editor. */
	readEntry: () => unknown
} & Pick<GridEditingSession, 'stageDraft' | 'unstageDraft' | 'readDraft'>): {
	/** The value of the cell on the row, which Escape reverts to. */
	seed: unknown
	draft: unknown
	refused: string | undefined
	/** Shows and stages a new value. */
	update: (next: unknown) => void
	/** Reverts the cell to the value of the row, and drops its draft (Escape). */
	cancel: () => void
} {
	const intl = useIntl()

	const seed = fieldValue(row, column)

	const [entry] = useState(readEntry)

	const [draft, setDraft] = useState<unknown>(() => {
		if (entry !== undefined) return entry

		const staged = readDraft(rowKey, column.id)

		return staged === undefined ? seed : staged.value
	})

	const [refusal, setRefusal] = useState(() =>
		entry === undefined ? readDraft(rowKey, column.id)?.error : undefined,
	)

	const [mountRow] = useState(row)

	useEffect(() => {
		if (entry !== undefined) stageDraft(rowKey, column.id, entry, mountRow)
	}, [entry, stageDraft, rowKey, column.id, mountRow])

	const update = (next: unknown) => {
		setDraft(next)

		setRefusal(undefined)

		stageDraft(rowKey, column.id, next, row)
	}

	const cancel = () => {
		setDraft(seed)

		setRefusal(undefined)

		unstageDraft(rowKey, column.id)
	}

	const refused =
		refusal === COMMIT_REFUSED ? intl.formatMessage(gridMessages.commitRefused) : refusal

	return { seed, draft, refused, update, cancel }
}
