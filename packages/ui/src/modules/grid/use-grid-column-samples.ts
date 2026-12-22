import { useCallback, useLayoutEffect, useState } from 'react'
import type { GridEditSession } from './engine/grid-edit/session'
import { inferEditorKind, sampleValue } from './engine/grid-edit/utilities'
import type { GridEditSource } from './grid-data-types'

/** The sample of each field that has or had a value. @internal */
type ColumnSamples = Map<PropertyKey, unknown>

/**
 * Writes the first value of each column of `source` into `samples`, and returns
 * whether an inferred editor changed with one. A column with no value keeps the
 * sample that it had. @internal
 */
function learnSamples<T>(
	samples: ColumnSamples,
	rows: GridEditSource<T>['rows'],
	columns: GridEditSource<T>['columns'],
): boolean {
	let changed = false

	for (const { field } of columns) {
		const sample = sampleValue(rows, field)

		if (field == null || sample == null) continue

		changed ||= inferEditorKind(samples.get(field)) !== inferEditorKind(sample)

		samples.set(field, sample)
	}

	return changed
}

/**
 * Gives a value of a column, for a cell with no value of its own. An editor and
 * a paste read the type of the cell from it. The first value in the rows is the
 * sample. A column whose last value goes keeps its sample, so a reader who
 * clears the only number of a column can type or paste a number again. The
 * sample is `undefined` for a column that never had a value.
 *
 * @remarks The samples are not state, because the cells read them from the
 * store of the session. A sample that changes the editor of its column notifies
 * that store, so an open editor with no draft changes with it, before the
 * paint. A grid that does not edit reads no rows.
 *
 * @internal
 */
export function useGridColumnSamples<T>(
	editable: boolean,
	{ rows, columns }: Pick<GridEditSource<T>, 'rows' | 'columns'>,
	session: Pick<GridEditSession, 'notify'>,
): (field: PropertyKey | undefined) => unknown {
	const [samples] = useState(() => {
		const initial: ColumnSamples = new Map()

		if (editable) learnSamples(initial, rows, columns)

		return initial
	})

	useLayoutEffect(() => {
		if (editable && learnSamples(samples, rows, columns)) session.notify()
	}, [editable, samples, rows, columns, session])

	return useCallback((field) => (field == null ? undefined : samples.get(field)), [samples])
}
