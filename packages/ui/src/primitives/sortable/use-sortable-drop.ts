'use client'

import { useControlLock } from '../control/context'

/** Makes each drop a cancel. */
const cancelEveryDrop = () => true

/**
 * The drop rule of a sortable scope. A drop commits only while the owner is
 * interactive and no lock scope, such as a `Form` that submits, locks it. A
 * drag that is in progress when a drop can no longer commit ends as a cancel at
 * its drop: dnd-kit reads `cancelDrop` at the drop, from the latest props, so
 * the owner keeps its end and cancel handlers attached. The cancel announces
 * the return, and the owner reverts its live moves. The lock changes no render.
 *
 * @param interactive - Whether the owner takes a drop when no lock applies.
 * @defaultValue true
 * @returns `commits`, which is true while a drop can commit, and `cancelDrop`
 * for `<DndContext>`, which is `undefined` while a drop can commit.
 * @internal
 */
export function useSortableDrop(interactive = true) {
	const locked = useControlLock()

	const commits = interactive && !locked

	return { commits, cancelDrop: commits ? undefined : cancelEveryDrop }
}
