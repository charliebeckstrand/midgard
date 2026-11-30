'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, MouseEvent, MouseEventHandler, ReactNode, Ref } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { focusFromInput } from '../focus/focus-from-input'
import {
	mergeTriggerProps,
	TriggerChild,
	triggerChild,
	triggerDisclosureProps,
} from '../trigger/trigger-child'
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
 * runs the two. The trigger stamps `data-open` while the panel is open, and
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
export function PanelTrigger({ children, ref, onClick, ...props }: PanelTriggerProps) {
	const { open, setOpen, panelId } = usePanelState()

	// A click in Safari does not focus a button. The trigger takes the focus
	// itself, as in the other browsers, so the panel gives the focus back to the
	// trigger when it closes, not to a field that had the focus before.
	const handleClick = (event: MouseEvent<HTMLElement>) => {
		focusFromInput(event.currentTarget)

		setOpen(true)
	}

	const child = triggerChild(children)

	// A consumer `ref` on the trigger joins the ref of the child.
	const childRef = useComposedRefs<HTMLElement>(
		child?.props.ref,
		ref as Ref<HTMLElement> | undefined,
	)

	if (child) {
		const childProps = mergeTriggerProps({ ...props, onClick }, child.props)

		return (
			<TriggerChild
				child={child}
				props={{
					...childProps,
					onClick: composeEventHandlers(
						childProps.onClick as MouseEventHandler | undefined,
						handleClick,
						{
							checkForDefaultPrevented: false,
						},
					),
					...triggerDisclosureProps(open, panelId, 'dialog', childProps),
				}}
				ref={childRef}
				slot="panel-trigger"
			/>
		)
	}

	return (
		<button
			data-slot="panel-trigger"
			{...props}
			ref={ref}
			type="button"
			// The open is the activation of the trigger, so a consumer's
			// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
			onClick={composeEventHandlers(onClick, handleClick, { checkForDefaultPrevented: false })}
			{...triggerDisclosureProps(open, panelId, 'dialog', props)}
		>
			{children}
		</button>
	)
}
