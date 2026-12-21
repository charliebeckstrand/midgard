'use client'

import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import type { ComponentProps } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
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

/** The props of a grip in a locked scope, in place of its listeners. */
const lockedProps = { 'aria-disabled': true, 'data-disabled': '' } as const

/** Props for {@link SortableGrip}. @internal */
export type SortableGripProps = Omit<ComponentProps<'button'>, 'ref' | 'type'> & {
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
 * The `role="button"` of dnd-kit is redundant on a native `<button>`, so the
 * grip drops it. The attributes and the listeners of the sortable come after
 * the consumer props. Thus a stray prop cannot remove the tab stop or the
 * pressed state. While the item is held, `aria-pressed` tells AT and
 * `data-dragging` closes the grab hand. dnd-kit presses the grip for its own
 * drags only, so the grip sets the state for a keyboard lift too.
 *
 * In a locked scope, such as a read-only `QueryBuilder` or a `Form` while a
 * submit runs, the grip drops its listeners, so neither a pointer nor a key
 * starts a drag. It stays enabled and in the tab order with `aria-disabled`, as
 * a locked `Button` does, so it keeps the focus that it has.
 * The children replace the default grip icon. A primitive never imports
 * `<Icon>` from `components/`, so the grip icon takes the same attributes and
 * the same icon ramp as an `<Icon>` here.
 *
 * @internal
 */
export function SortableGrip({
	sortable,
	label,
	size,
	children,
	className,
	...props
}: SortableGripProps) {
	const { setActivatorNodeRef, attributes, listeners, dragging } = sortable

	const locked = useControlLock()

	const { role: _role, ...gripAttributes } = attributes ?? {}

	return (
		<button
			aria-label={label}
			{...props}
			ref={setActivatorNodeRef}
			{...gripAttributes}
			{...(locked ? lockedProps : listeners)}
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
