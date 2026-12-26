'use client'

import type {
	Announcements,
	DndContextProps,
	KeyboardCoordinateGetter,
	SensorDescriptor,
	SensorOptions,
} from '@dnd-kit/core'
import { useId, useMemo } from 'react'
import { useDragCursor } from '../../hooks/use-drag-cursor'
import { useControlLock } from '../control/context'
import { useIntl } from '../intl/context'
import { sortableMessages } from './sortable-messages'
import type { SortableTouch } from './use-sortable-sensors'
import { useSortableSensors } from './use-sortable-sensors'

/**
 * Options for {@link useSortableContext}: the keyboard mode, the announcements,
 * the drag state, and the drop rule of one `<DndContext>`.
 *
 * @internal
 */
export type SortableContextOptions = {
	/**
	 * How the keyboard moves an item. `'sensor'` arms the keyboard sensor of
	 * dnd-kit, which drops with Space and cancels with Escape. `'lift'` arms no
	 * keyboard sensor, because the owner reorders with `useKeyboardLifted`, which
	 * also drops with Enter. The handles describe the keys of the mode.
	 */
	keyboard: 'sensor' | 'lift'
	/**
	 * The coordinate getter of the keyboard sensor. Only `'sensor'` reads it.
	 *
	 * @defaultValue `sortableKeyboardCoordinates`
	 */
	keyboardCoordinateGetter?: KeyboardCoordinateGetter
	/** How a finger starts a drag: with a move on a grip, or with a hold. @defaultValue 'move' */
	touch?: SortableTouch
	/** The live-region text of each drag step, in the language of the reader. */
	announcements: Announcements
	/** Whether a drag is live. The page holds the grabbing cursor while it is. */
	dragging: boolean
	/**
	 * Whether the drag is over a place that refuses the item. The page then holds
	 * the not-allowed cursor.
	 *
	 * @defaultValue false
	 */
	refused?: boolean
	/**
	 * Whether the owner takes a drop when no lock applies. A drag that runs when
	 * the owner stops taking a drop ends as a cancel at its drop.
	 *
	 * @defaultValue true
	 */
	interactive?: boolean
}

/** Makes each drop a cancel. */
const cancelEveryDrop = () => true

/**
 * The props of `<DndContext>` that each sortable scope shares. The owner adds
 * its collision detection and its drag handlers.
 *
 * @internal
 */
export type SortableContextProps = {
	id: string
	sensors: SensorDescriptor<SensorOptions>[]
	accessibility: NonNullable<DndContextProps['accessibility']>
	cancelDrop: DndContextProps['cancelDrop']
}

/**
 * The one setup of a `<DndContext>` in this package. A sortable list, a Kanban,
 * the Grid group manager, and a Dashboard use it.
 *
 * The setup gives:
 *
 * - an id from `useId`. Without an id, dnd-kit makes the id of the drag
 *   description from a counter that each render in the process shares. The
 *   server and the browser then give different ids, and the handles point at no
 *   element.
 * - the sensors of {@link useSortableSensors}, with the keyboard sensor only for
 *   `keyboard: 'sensor'`.
 * - the announcements, and the instructions of the handles for the keyboard
 *   mode.
 * - the drop rule of the scope. A drop commits only while the owner is
 *   interactive and no lock scope, such as a `Form` that submits, locks it. A
 *   drag that is in progress when a drop can no longer commit ends as a cancel
 *   at its drop: dnd-kit reads `cancelDrop` at the drop, from the latest props,
 *   so the owner keeps its end and cancel handlers attached. The cancel
 *   announces the return, and the owner reverts its live moves.
 * - the grabbing cursor on the page while `dragging` is true. dnd-kit sets no
 *   cursor, so the element under the pointer would set it.
 *
 * @returns `commits`, which is true while a drop can commit, and
 * `contextProps`, which spreads onto `<DndContext>`. `contextProps` keeps its
 * identity while its parts hold.
 *
 * @internal
 */
export function useSortableContext({
	keyboard,
	keyboardCoordinateGetter,
	touch,
	announcements,
	dragging,
	refused = false,
	interactive = true,
}: SortableContextOptions) {
	const intl = useIntl()

	const locked = useControlLock()

	const commits = interactive && !locked

	const cancelDrop = commits ? undefined : cancelEveryDrop

	const sensors = useSortableSensors({
		keyboard: keyboard === 'sensor',
		keyboardCoordinateGetter,
		touch,
	})

	const id = useId()

	useDragCursor(dragging, refused ? 'not-allowed' : 'grabbing')

	const instructions =
		keyboard === 'sensor' ? sortableMessages.sensorInstructions : sortableMessages.liftInstructions

	const accessibility = useMemo(
		() => ({
			announcements,
			screenReaderInstructions: { draggable: intl.formatMessage(instructions) },
		}),
		[announcements, intl, instructions],
	)

	const contextProps = useMemo<SortableContextProps>(
		() => ({ id, sensors, accessibility, cancelDrop }),
		[id, sensors, accessibility, cancelDrop],
	)

	return { commits, contextProps }
}
