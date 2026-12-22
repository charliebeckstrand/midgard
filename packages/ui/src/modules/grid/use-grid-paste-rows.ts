'use client'

import type { RefObject } from 'react'
import { useMemo } from 'react'
import { announce } from '../../core/announcer'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { describePasteRows } from './engine/grid-announcements'
import type { GridNewRowPosition } from './engine/grid-cursor/position'
import { findColumn, isBlankDraft, isColumnEditable } from './engine/grid-edit/utilities'
import type { GridRowAddResult } from './engine/grid-new-row'
import { coercePaste } from './engine/grid-range/paste'
import { unguardField } from './engine/grid-range/tsv'
import type { GridEditSource } from './grid-data-types'
import type { GridColumn } from './types'
import type { GridNewRowApi } from './use-grid-new-row'

/** One line of a paste after the last data row: each field with the id of its column. @internal */
export type GridPasteLine = readonly { columnId: string | number; text: string }[]

/**
 * The values of one line of a paste for the new-row slot, each by its column
 * id, and the count of its fields that the slot does not take. A field with text in a column that the
 * slot cannot edit, or that has no `field`, is skipped. So is a text that does
 * not fit the kind of its column, in a column with no `parse`. The text loses
 * the guard apostrophe of a copy. {@link GridColumn.parse} reads it in place of
 * the default reading, as it does for a data row, with the line as its row:
 * the values of the line as the grid reads them with no `parse`, keyed by
 * `field`, as `validate` reads the row of the slot.
 */
function readLine<T>(
	source: GridEditSource<T>,
	columnSample: (field: PropertyKey | undefined) => unknown,
	line: GridPasteLine,
) {
	const read: { column: GridColumn<T>; text: string; value: unknown }[] = []

	const row: Record<string, unknown> = {}

	let skipped = 0

	for (const { columnId, text: raw } of line) {
		const text = unguardField(raw)

		const column = findColumn(source.columns, columnId)

		const field = column?.field

		const editable = column !== undefined && field != null && isColumnEditable(column)

		// The default reading gives the row of `parse`. A column with `parse`
		// reads the text through it in place of the default, as a data row does.
		const value = editable ? coercePaste(text, columnSample(field)) : null

		if (!editable || (!value && !column.parse)) {
			if (text.trim() !== '') skipped++

			continue
		}

		read.push({ column, text, value: value?.value })

		if (value) row[String(field)] = value.value
	}

	const entries = read.map(
		({ column, text, value }) =>
			[column.id, column.parse ? column.parse(text, row as T) : value] as const,
	)

	return { entries, skipped }
}

/**
 * Puts the values of one line in the new-row slot and adds it, and gives what
 * became of the add. A line with no value adds nothing and does not reach the
 * slot: the slot would run its checks on it, and a `required` column would
 * refuse it and stop the paste.
 */
async function addLine(
	entries: readonly (readonly [string | number, unknown])[],
	stageRow: GridNewRowApi['stageRow'],
	submitRow: GridNewRowApi['submitRow'],
): Promise<Awaited<GridRowAddResult>> {
	if (entries.every(([, value]) => isBlankDraft(value))) return 'empty'

	stageRow(entries)

	return submitRow(true)
}

/** What became of the lines of a paste, which its message counts. */
type PasteRowsOutcome = Parameters<typeof describePasteRows>[1]

/**
 * Adds the lines of a paste one at a time through {@link addLine}. Each line
 * waits for the add of the line before it. The adds stop at the first line
 * that the slot refuses or that finds the slot busy, or whose add throws.
 *
 * `outcome` starts with each line in `rest`. Each line that ends moves out of
 * it, so the counts hold also when an add throws.
 */
async function addLines<T>(
	lines: readonly GridPasteLine[],
	sourceRef: RefObject<GridEditSource<T>>,
	columnSample: (field: PropertyKey | undefined) => unknown,
	stageRow: GridNewRowApi['stageRow'],
	submitRow: GridNewRowApi['submitRow'],
	outcome: PasteRowsOutcome,
): Promise<void> {
	for (const line of lines) {
		const read = readLine(sourceRef.current, columnSample, line)

		outcome.skipped += read.skipped

		const result = await addLine(read.entries, stageRow, submitRow)

		if (result === 'busy') return

		outcome.rest--

		if (result === 'added') outcome.added++

		if (result === 'refused') {
			outcome.refused++

			return
		}
	}
}

/**
 * Adds the lines of a paste after the last data row through the new-row slot,
 * one line at a time, as if the user typed each line into the slot and
 * pressed Enter. Each line waits for the add of the line before it. The slot
 * runs its checks, `onRowAdd`, and its pending state for each line.
 *
 * At the first refused line, the paste stops. That line stays in the slot
 * with its errors and focus, so the user can fix it and add it. A slot that
 * holds an entry of the user, or an add in flight, takes no line, so the
 * paste stops at the last row. One message speaks for the whole paste, after
 * the message of the cells that it wrote into the data rows. It also speaks
 * when an add or a {@link GridColumn.parse} throws, before the paste rejects. The rows that a
 * paste adds are not in the history, as no add of the slot is.
 *
 * `undefined` when the grid shows no new-row slot, so the paste stops at the
 * last row.
 *
 * @internal
 */
export function useGridPasteRows<T>({
	position,
	editSourceRef,
	columnSample,
	submitRow,
	holdsEntry,
	stageRow,
}: Pick<GridNewRowApi, 'submitRow' | 'holdsEntry' | 'stageRow'> & {
	position: GridNewRowPosition
	editSourceRef: RefObject<GridEditSource<T>>
	/** A value of a column, which gives the type of a pasted text. */
	columnSample: (field: PropertyKey | undefined) => unknown
}): ((lines: readonly GridPasteLine[], lead: string | null) => Promise<void>) | undefined {
	const intl = useIntl()

	const paste = useStableEvent(async (lines: readonly GridPasteLine[], lead: string | null) => {
		const held = holdsEntry()

		const outcome = { added: 0, refused: 0, rest: lines.length, skipped: 0, held }

		const adds = held
			? Promise.resolve()
			: addLines(lines, editSourceRef, columnSample, stageRow, submitRow, outcome)

		await adds.finally(() => announce(describePasteRows(intl, outcome, lead)))
	})

	return useMemo(() => (position === null ? undefined : paste), [position, paste])
}
