'use client'

import type { RefObject } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { useReportedChangeEvent } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import type {
	GridHistory,
	GridHistoryCell,
	GridHistoryEntry,
	GridHistoryRead,
	GridHistoryResult,
	GridHistoryStep,
} from './engine/grid-edit/history'
import {
	EMPTY_HISTORY,
	recordHistory,
	restoreHistory,
	takeHistory,
} from './engine/grid-edit/history'
import type { GridHistoryState } from './grid-editing-types'

/**
 * The undo history of an editable grid, as the editing layer reads it. The
 * history lives in a ref, because no cell renders from it.
 *
 * @internal
 */
export type GridEditHistory = {
	/** Whether {@link GridEditableOptions.history} turns the history on. */
	on: boolean
	/** The count of the switches of the history, on or off. An async save keeps the count it was sent at. */
	epochRef: RefObject<number>
	/** Records one saved entry. It does nothing while the history is off. */
	record: (entry: GridHistoryEntry) => void
	/** Takes one step, and keeps the history that the step leaves. */
	take: (step: GridHistoryStep, read: GridHistoryRead) => GridHistoryResult
	/** Puts back the cells of a step that the sink refused. */
	restore: (step: GridHistoryStep, refused: readonly GridHistoryCell[]) => void
}

/** Whether two history states say the same. */
function sameState(a: GridHistoryState, b: GridHistoryState): boolean {
	return a.canUndo === b.canUndo && a.canRedo === b.canRedo
}

/** A history with no entries, as its state reads. */
const EMPTY_STATE: GridHistoryState = { canUndo: false, canRedo: false }

/**
 * Holds the undo history of an editable grid. A history that the config turns
 * off does not come back when it turns on again. `record`, `take`, and
 * `restore` keep their identity, so the sweep and the settle can read them without a new
 * dependency. `onChange` hears the state each time either value flips.
 *
 * @param history - The {@link GridEditableOptions.history} flag.
 * @param onChange - The {@link GridEditableOptions.onHistoryChange} callback.
 * @internal
 */
export function useGridEditHistory(
	history: boolean | undefined,
	onChange?: (state: GridHistoryState) => void,
): GridEditHistory {
	const on = history === true

	const ref = useRef<GridHistory>(EMPTY_HISTORY)

	const epochRef = useRef(0)

	// The flag that the last switch left. A hidden Activity runs the effect below
	// again as it shows the grid, and that is not a switch.
	const switchedRef = useRef(on)

	// A change that flips nothing stays silent.
	const report = useReportedChangeEvent(EMPTY_STATE, onChange, sameState)

	const set = useStableEvent((next: GridHistory) => {
		ref.current = next

		report({ canUndo: next.undo.length > 0, canRedo: next.redo.length > 0 })
	})

	const record = useStableEvent((entry: GridHistoryEntry) => {
		if (on) set(recordHistory(ref.current, entry))
	})

	const take = useStableEvent((step: GridHistoryStep, read: GridHistoryRead) => {
		const result = takeHistory(ref.current, step, read)

		set(result.history)

		return result
	})

	const restore = useStableEvent((step: GridHistoryStep, refused: readonly GridHistoryCell[]) => {
		if (on) set(restoreHistory(ref.current, step, refused))
	})

	useEffect(() => {
		if (switchedRef.current === on) return

		switchedRef.current = on

		epochRef.current += 1

		if (!on) set(EMPTY_HISTORY)
	}, [on, set])

	return useMemo(() => ({ on, epochRef, record, take, restore }), [on, record, take, restore])
}
