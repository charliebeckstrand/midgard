import { useCallback, useLayoutEffect, useState } from 'react'
import type { GridEditSession } from './engine/grid-edit/session'
import type { EditorKind } from './engine/grid-edit/utilities'
import { inferEditorKind, sampleValue } from './engine/grid-edit/utilities'
import type { GridEditSource } from './grid-data-types'

/** The editor that the grid infers for each field that has or had a value. @internal */
type ColumnKinds = Map<PropertyKey, EditorKind>

/**
 * Writes the kind of each column of `source` that has a value into `kinds`, and
 * returns whether a kind changed. A column with no value keeps the kind that it
 * had. @internal
 */
function learnKinds<T>(kinds: ColumnKinds, { columns, rows }: GridEditSource<T>): boolean {
	let changed = false

	for (const { field } of columns) {
		const sample = sampleValue(rows, field)

		if (field == null || sample == null) continue

		const kind = inferEditorKind(sample)

		if (kinds.get(field) === kind) continue

		kinds.set(field, kind)

		changed = true
	}

	return changed
}

/**
 * Gives the editor that the grid infers for a column, for a cell with no value
 * of its own. The first value in the rows decides it. A column whose last value
 * goes keeps its kind, so a reader who clears the only number of a column can
 * type a number again. A column that never had a value gets a text editor.
 *
 * @remarks The kinds are not state, because the cells read them from the store
 * of the session. A change of a kind notifies that store, so an open editor
 * with no draft changes with it, before the paint. A grid that does not edit
 * reads no rows.
 *
 * @internal
 */
export function useGridColumnKinds<T>(
	editable: boolean,
	source: GridEditSource<T>,
	session: Pick<GridEditSession, 'notify'>,
): (column: { field?: PropertyKey }) => EditorKind {
	const [kinds] = useState(() => {
		const initial: ColumnKinds = new Map()

		if (editable) learnKinds(initial, source)

		return initial
	})

	useLayoutEffect(() => {
		if (editable && learnKinds(kinds, source)) session.notify()
	}, [editable, kinds, source, session])

	return useCallback(
		({ field }) => (field == null ? undefined : kinds.get(field)) ?? 'text',
		[kinds],
	)
}
