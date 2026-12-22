'use client'

import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, KeyboardEvent, SyntheticEvent } from 'react'
import { useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/icon'
import { k } from '../../recipes/kata/icon'
import { useControlLock } from '../control/context'
import { Glyph } from '../glyph/glyph'

/**
 * The drag bindings that a {@link SortableGrip} carries. A dnd-kit sortable
 * gives all of them.
 *
 * @internal
 */
export type SortableGripBindings = {
	/** The activator ref, so dnd-kit returns the focus to the grip after a drag. */
	setActivatorNodeRef?: (element: HTMLElement | null) => void
	/** The accessibility attributes of the sortable. */
	attributes?: DraggableAttributes
	/** The pointer and keyboard listeners of the sortable. */
	listeners: DraggableSyntheticListeners
	/**
	 * Whether a pointer or a keyboard lift holds the item now. It presses the grip
	 * and closes the grab hand.
	 */
	dragging: boolean
}

/** The props of a grip in a locked scope, in place of its listeners and its press. */
const lockedProps = { 'aria-disabled': true, 'data-disabled': '', onClick: undefined } as const

type Handler = (event: SyntheticEvent) => void

/**
 * The listeners of the sortable, each after the handler that the props have for
 * the same event. A handler that calls `preventDefault()` cancels the listener.
 */
function composeListeners(
	props: Record<string, unknown>,
	listeners: DraggableSyntheticListeners,
): Record<string, Handler> {
	return Object.fromEntries(
		Object.entries(listeners ?? {}).map(([key, listener]) => [
			key,
			composeEventHandlers(props[key] as Handler | undefined, listener as Handler),
		]),
	)
}

/** Props for {@link SortableGrip}. @internal */
export type SortableGripProps = Omit<ComponentProps<'button'>, 'type'> & {
	/** The bindings of the sortable item that the grip drags. */
	sortable: SortableGripBindings
	/** The accessible name, for example "Reorder Revenue". */
	label?: string
	/** The size step of the default grip icon. By default the icon takes the step of its density scope. */
	size?: ScaleStep<typeof scale>
}

/**
 * The drag grip of a sortable item: a native `<button>` that takes the drag
 * bindings of the item. It is the only part of the item
 * that starts a drag, so the rest of the item keeps its controls and its touch
 * scrolling.
 *
 * @remarks
 * The `role="button"` of dnd-kit is redundant on a native `<button>`, so the grip
 * drops it. The attributes of the sortable come after the consumer props. Thus a
 * stray prop cannot remove the tab stop or the pressed state. A listener of the
 * sortable runs after the consumer handler of the same event, so the grip can
 * also be the trigger of a menu (`MenuMoveGrip`). A Space that lifts the item
 * does not also press the grip. While the item is held, `aria-pressed` tells AT
 * and `data-dragging` closes the grab hand. dnd-kit presses the grip for its own
 * drags only, so the grip sets the state for a keyboard lift too.
 *
 * In a locked scope, such as a read-only `QueryBuilder` or a `Form` while a
 * submit runs, the grip drops its listeners and its press, so neither a pointer
 * nor a key starts a drag or opens a menu. It stays enabled and in the tab order
 * with `aria-disabled`, as a locked `Button` does, so it keeps the focus that it
 * has. The children replace the default grip icon. A primitive never imports
 * `<Icon>` from `components/`, so the grip icon takes the same attributes and the
 * same icon ramp as an `<Icon>` here.
 *
 * @internal
 */
export function SortableGrip({
	sortable,
	label,
	size,
	children,
	className,
	ref,
	onKeyUp,
	...props
}: SortableGripProps) {
	const { setActivatorNodeRef, attributes, listeners, dragging } = sortable

	const locked = useControlLock()

	const setNode = useComposedRefs<HTMLButtonElement>(setActivatorNodeRef, ref)

	const handlers = {
		...props,
		...(locked ? lockedProps : composeListeners(props, listeners)),
	}

	// Firefox can press a button on the release of a Space whose keydown was
	// canceled. The release of a Space that lifts or drops the item presses
	// nothing. dnd-kit cancels the Space of a drop on the document, after this
	// handler, so the hold tells of a drop.
	const spaceTaken = useRef(false)

	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		handlers.onKeyDown?.(event)

		if (event.key === ' ' && !event.repeat) {
			spaceTaken.current = dragging || event.defaultPrevented
		}
	}

	const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
		onKeyUp?.(event)

		if (event.key === ' ' && spaceTaken.current) event.preventDefault()
	}

	const { role: _role, ...gripAttributes } = attributes ?? {}

	return (
		<button
			aria-label={label}
			{...handlers}
			ref={setNode}
			{...gripAttributes}
			{...(locked && { 'aria-disabled': true })}
			onKeyDown={handleKeyDown}
			onKeyUp={handleKeyUp}
			aria-pressed={ariaAttr(dragging)}
			type="button"
			data-dragging={dataAttr(dragging)}
			className={cn(className)}
		>
			{children ?? (
				<Glyph
					icon={GripVertical}
					data-slot="icon"
					data-density={size}
					className={cn('shrink-0', k().base)}
				/>
			)}
		</button>
	)
}
