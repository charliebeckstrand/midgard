'use client'

import type { ReactNode } from 'react'
import { useCallback, useSyncExternalStore } from 'react'
import { noop, noopSubscribe } from '../../utilities/noop'
import { useGridEditingSessionOrNull } from './context'
import type { GridRowActionsContext } from './grid-editing-types'

/**
 * Renders a row's {@link GridColumn.actions} slot with its editing context.
 *
 * @remarks The slot renders in every grid, editable or not, so it reads the
 * session optionally and reports `editing: false` where there is none. An
 * actions column then needs no guard against a binding it can lack. `edit`
 * is the entry of a double click, `expand` is the Shift+Enter of the cursor,
 * and `save` and `discard` are the same exit
 * the grid's own keys take. That is what keeps a consumer's control and the
 * grid's own gestures opening and ending a row the same way.
 *
 * @internal
 */
export function GridRowActions<T>({
	render,
	row,
	rowKey,
}: {
	render: (row: T, context: GridRowActionsContext) => ReactNode
	row: T
	rowKey: string | number
}) {
	const session = useGridEditingSessionOrNull()

	const store = session?.activeEditStore

	// The row's own flag, so a row that opens or closes renders its own slot.
	// On a phone the row edits in an overlay, so the flag waits until that
	// overlay has finished opening.
	const overlay = session?.overlay ?? null

	const readEditing = useCallback(
		() => (store?.rows().has(rowKey) ?? false) && (overlay === null || store?.shown() === rowKey),
		[store, rowKey, overlay],
	)

	const editing = useSyncExternalStore(store?.subscribe ?? noopSubscribe, readEditing, readEditing)

	const context: GridRowActionsContext = session
		? {
				editing,
				edit: () => session.editRow(rowKey),
				expand: () => session.expandRow(rowKey),
				save: () => session.endSession(rowKey, 'save'),
				discard: () => session.endSession(rowKey, 'discard'),
			}
		: { editing: false, edit: noop, expand: noop, save: noop, discard: noop }

	return render(row, context)
}
