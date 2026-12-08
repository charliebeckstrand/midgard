'use client'

import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useLayoutEffect, useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useA11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { useInactiveMounted } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/accordion'
import { AccordionItemContext, useAccordion } from './context'

/** Props for {@link AccordionItem}. The `<div>` of the item takes the rest. */
export type AccordionItemProps = Omit<ComponentProps<'div'>, 'children'> & {
	/** Stable key identifying this section within the parent's open set. */
	value: string
	/**
	 * Prevents toggling, and removes the trigger from the Tab sequence and from
	 * arrow-key navigation. When the trigger has the focus, the focus moves to
	 * the next enabled header.
	 * @defaultValue false
	 */
	disabled?: boolean
	children: ReactNode
}

/**
 * A single accordion section. Registers its open state under `value` with the
 * enclosing {@link Accordion} and provides the trigger/panel a11y wiring to its
 * descendants via {@link useAccordionItem}. The item stamps `data-open` while it
 * is open, and `data-disabled` while it is disabled.
 *
 * @see {@link AccordionTrigger}
 * @see {@link AccordionPanel}
 */

export function AccordionItem({
	value,
	disabled = false,
	className,
	children,
	...props
}: AccordionItemProps) {
	const {
		variant,
		mount,
		region,
		collapsible,
		openStore,
		toggle: toggleValue,
		onTriggerKeyDown,
		focusNextHeader,
	} = useAccordion()

	// The item reads its own value, so a toggle renders only the items that open
	// or close.
	const open = useKeyedValue(openStore, value)

	const toggle = useCallback(() => {
		if (!disabled) toggleValue(value)
	}, [disabled, toggleValue, value])

	const inactiveMounted = useInactiveMounted(mount)

	// A generated scope per item namespaces the trigger/panel ids. An open panel
	// is in the DOM, and a closed panel only under `mount="always"` after
	// hydration, because the server markup does not hold it.
	const disclosure = useA11yDisclosure({ expanded: open, present: open || inactiveMounted })

	// A disabled button loses the focus, and the browser moves it to the body.
	// The header gives it to the next enabled header first.
	const { triggerId } = disclosure

	useLayoutEffect(() => {
		if (!disabled) return

		const header = document.getElementById(triggerId)

		if (header && header === header.ownerDocument.activeElement) focusNextHeader(header)
	}, [disabled, triggerId, focusNextHeader])

	// The wiring is whole here, so each reader of `useAccordionItem` gets all of
	// it. An open section that a toggle cannot close is `aria-disabled`, per the
	// WAI-ARIA accordion pattern. The anchor and the key handler put a custom
	// header in the arrow keys of the root, as they put an `AccordionTrigger`
	// there.
	const triggerProps = useMemo(
		() => ({
			...disclosure.triggerProps,
			'aria-disabled': ariaAttr(open && !collapsible),
			'data-slot': 'accordion-trigger' as const,
			onKeyDown: onTriggerKeyDown,
		}),
		[disclosure.triggerProps, open, collapsible, onTriggerKeyDown],
	)

	// Without the region, the panel keeps only the id that the `aria-controls` of
	// its header button points to. The item resolves the role, so a custom panel
	// gets it as an `AccordionPanel` does.
	const panelProps = useMemo(
		() =>
			region
				? { ...disclosure.panelProps, role: 'region' as const }
				: { id: disclosure.panelProps.id },
		[disclosure.panelProps, region],
	)

	const context = useMemo(
		() => ({ value, open, toggle, disabled, triggerProps, panelProps }),
		[value, open, toggle, disabled, triggerProps, panelProps],
	)

	return (
		<AccordionItemContext value={context}>
			<div
				data-slot="accordion-item"
				{...props}
				data-open={dataAttr(open)}
				data-disabled={dataAttr(disabled)}
				className={cn(k({ variant }).item, className)}
			>
				{children}
			</div>
		</AccordionItemContext>
	)
}
