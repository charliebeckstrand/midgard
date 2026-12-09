'use client'

import { useClick, useInteractions } from '@floating-ui/react'
import type { ComponentProps, ReactNode } from 'react'
import { useId, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useControllableFlag } from '../../hooks/use-controllable'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import { useFloatingDisclosure } from '../../primitives/floating/use-floating-disclosure'
import { PopoverContext, PopoverPositionContext } from './context'

/**
 * Props for {@link Popover}: floating `placement` and controlled or uncontrolled
 * `open` state. The root `<span>` takes the rest.
 */
export type PopoverProps = Omit<ComponentProps<'span'>, 'children'> & {
	/**
	 * The side and the alignment of the panel. A `<side>-auto` value aligns the panel to the
	 * edge of the trigger that is nearer to the edge of the viewport.
	 * @defaultValue 'bottom'
	 */
	placement?: FloatingPlacement
	/**
	 * Controlled open state. Pair it with `onOpenChange`.
	 *
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial open state when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/** Fires when the open state changes. */
	onOpenChange?: (open: boolean) => void
	/**
	 * Classes for the root. The root is `display: contents`, so it adds no box to the layout, and a
	 * box utility has no effect on it. A display class, such as `block`, replaces `contents`.
	 */
	className?: string
	children: ReactNode
}

/**
 * A **non-modal** floating dialog that opens on a click of its trigger. It
 * supplies positioning and disclosure state to its trigger and panel via
 * context, controlled or uncontrolled through `open`/`onOpenChange`. The panel
 * does not trap focus and carries no `aria-modal`. Tab moves through it and on
 * into the page, an outside press dismisses it, and focus returns to the
 * trigger on close. Reach for `Dialog` when content needs modal containment.
 */
export function Popover({
	placement = 'bottom',
	open: openProp,
	defaultOpen,
	onOpenChange,
	className,
	children,
	...props
}: PopoverProps) {
	// The trigger (`aria-haspopup="dialog"`) and the panel (`role="dialog"`)
	// carry their own roles. The disclosure takes no role, because floating-ui's
	// `useRole` stamps a second, unnamed `role="dialog"` onto the positioning
	// wrapper. `panelId` wires the trigger's `aria-controls` to the real panel.
	const panelId = useId()

	// The panel reports its role, because only a named panel is a dialog.
	const [dialog, setDialog] = useState(true)

	const [open, setOpenFlag] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const triggerRef = useRef<HTMLElement | null>(null)

	const { setOpen, close, refs, floatingStyles, context, getReference, dismiss } =
		useFloatingDisclosure({
			open,
			onOpenChange: setOpenFlag,
			placement,
			offset: 8,
			returnFocusTo: triggerRef,
		})

	const click = useClick(context)

	const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss])

	const contextValue = useMemo(
		() => ({
			open,
			panelId,
			dialog,
			setDialog,
			setOpen,
			close,
			triggerRef,
			setReference: refs.setReference,
			setFloating: refs.setFloating,
			getReference,
			getReferenceProps,
			getFloatingProps,
		}),
		[
			open,
			panelId,
			dialog,
			setOpen,
			close,
			refs.setReference,
			refs.setFloating,
			getReference,
			getReferenceProps,
			getFloatingProps,
		],
	)

	// Both members re-identify on every reposition, so they ride a context of
	// their own that only the panel reads.
	const position = useMemo(
		() => ({ floatingStyles, floatingContext: context }),
		[floatingStyles, context],
	)

	return (
		<PopoverContext value={contextValue}>
			<PopoverPositionContext value={position}>
				{/* contents: the root only holds the context. A box here takes the place of the
				    trigger in the layout of its parent, and breaks a run of text in two. The root
				    is a `<span>`, so it is valid in phrasing content such as a `<p>`. The panel
				    renders in a portal, so only the trigger is inside the `<span>`. */}
				<span data-slot="popover" {...props} className={cn('contents', className)}>
					{children}
				</span>
			</PopoverPositionContext>
		</PopoverContext>
	)
}
