'use client'

import type { ComponentProps, MouseEvent, MouseEventHandler, ReactNode } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { focusFromInput } from '../focus/focus-from-input'
import { TriggerElement, triggerDisclosureProps } from '../trigger/trigger-element'
import { usePanelState } from './context'

/**
 * Props for {@link PanelTrigger}. The `<button>` of the trigger takes the rest.
 * With a single element child, the clone of the child takes the rest instead.
 *
 * @internal
 */
export type PanelTriggerProps = ComponentProps<'button'> & {
	/**
	 * What opens the panel. A single element is cloned, so it keeps its own
	 * `onClick`. Anything else renders inside the trigger's own
	 * `<button>`, as `PopoverTrigger` does with its child.
	 */
	children: ReactNode
}

/**
 * A trigger that opens the panel of the enclosing Dialog, Sheet, or Drawer root.
 * A single element child is cloned, and a click on it opens the panel after the
 * child's own `onClick`. Anything else renders inside the trigger's own `<button>`.
 * Either way the trigger carries `aria-haspopup="dialog"`, `aria-expanded`, and,
 * while the panel is open, `aria-controls`. The other props of the trigger go
 * to a cloned child. The props of the child win a clash, and a handler on both
 * runs the two. The `className` of the trigger joins the `className` of a
 * cloned child, and the child wins a clash. The trigger stamps `data-open` while the panel is open, and
 * `data-disabled` while it is disabled.
 *
 * The trigger writes `data-slot="panel-trigger"` only on its own `<button>` or
 * on a host element child that has no `data-slot` of its own.
 *
 * @remarks The trigger reads the open state with {@link usePanelState}, so it
 * must be inside the root. A trigger outside the root throws.
 *
 * @internal
 */
export function PanelTrigger({ children, className, ref, ...props }: PanelTriggerProps) {
	const { open, setOpen, panelId } = usePanelState()

	// A click in Safari does not focus a button. The trigger takes the focus
	// itself, as in the other browsers, so the panel gives the focus back to the
	// trigger when it closes, not to a field that had the focus before.
	const handleClick = (event: MouseEvent<HTMLElement>) => {
		focusFromInput(event.currentTarget)

		setOpen(true)
	}

	return (
		<TriggerElement
			as="button"
			slot="panel-trigger"
			props={props}
			own={(elementProps) => ({
				// The open is the activation of the trigger, so a consumer's
				// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
				onClick: composeEventHandlers(
					elementProps.onClick as MouseEventHandler | undefined,
					handleClick,
					{ checkForDefaultPrevented: false },
				),
				...triggerDisclosureProps(open, panelId, 'dialog', elementProps),
			})}
			ref={ref}
			className={className}
		>
			{children}
		</TriggerElement>
	)
}
