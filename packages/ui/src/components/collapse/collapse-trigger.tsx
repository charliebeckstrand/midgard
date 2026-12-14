'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/collapse'
import { useCollapseContext } from './context'

/** Props for {@link CollapseTrigger}; extends native `<button>` attributes. */
export type CollapseTriggerProps = ComponentProps<'button'>

/**
 * Button that toggles the enclosing {@link Collapse} for the compound API.
 * Spreads consumer props first, then overlays the context-driven toggle and
 * a11y wiring (`aria-expanded`, plus `aria-controls` while open), preserving
 * any supplied `onClick`.
 * The button stamps `data-open` while the panel is open, and `data-disabled`
 * while it is disabled. The trigger draws no chevron of its own: put a
 * {@link CollapseIndicator} in it for one.
 *
 * @remarks The `data-slot` anchor stays renameable, because no library selector
 * reads it ([CONVENTIONS.md](CONVENTIONS.md) §3.9).
 */
export function CollapseTrigger({ className, children, onClick, ...props }: CollapseTriggerProps) {
	const { open, toggle, triggerProps } = useCollapseContext()

	return (
		<button
			data-slot="collapse-trigger"
			// Consumer props spread first; the type, the a11y id wiring
			// (aria-expanded/aria-controls) and the context-driven toggle below
			// take precedence.
			{...props}
			type="button"
			{...triggerProps}
			data-open={dataAttr(open)}
			data-disabled={dataAttr(props.disabled === true)}
			// The toggle is the activation the trigger exists to perform, so a
			// consumer's preventDefault() does not cancel it (CONVENTIONS.md §3.9).
			onClick={composeEventHandlers(onClick, toggle, { checkForDefaultPrevented: false })}
			className={cn(k().trigger, className)}
		>
			{children}
		</button>
	)
}
