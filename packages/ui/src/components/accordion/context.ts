'use client'

import type { KeyboardEvent } from 'react'
import { createContext } from '../../core/create-context'
import type { A11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import type { Mount } from '../../primitives/mount'
import type { AccordionVariants } from '../../recipes/kata/accordion'
import type { AriaProps } from '../../types/aria-props'
import type { KeyedStore } from '../../utilities/keyed-store'

type AccordionContextValue = {
	variant: NonNullable<AccordionVariants['variant']>
	mount: Mount
	/** Whether each open panel is a named `region` landmark. */
	region: boolean
	/** Whether each value is open. An item subscribes to its own value. */
	openStore: KeyedStore<string, boolean>
	toggle: (value: string) => void
	/** Whether a toggle can close an open section. */
	collapsible: boolean
	/** The root's arrival callback, raised by the section panel that owns the motion. */
	onOpenComplete?: (value: string) => void
	/** The arrow-key navigation of the root, which each header button runs. */
	onTriggerKeyDown: (event: KeyboardEvent) => void
	/** Moves the focus from a header button to the next enabled header, after the last to the first. */
	focusNextHeader: (from: HTMLElement) => void
}

/**
 * Reads the enclosing {@link Accordion} context: resolved `variant` plus the
 * shared `openStore`/`toggle` operating on the open set. Throws outside an accordion.
 * @internal
 */
export const [AccordionContext, useAccordion] = createContext<AccordionContextValue>('Accordion')

type AccordionItemContextValue = {
	value: string
	open: boolean
	toggle: () => void
	disabled: boolean
	/**
	 * The props of the header button: its `id` and `aria-expanded`. The
	 * `aria-controls` names the panel only while the panel is in the DOM. The
	 * `aria-disabled` marks an open section that a toggle cannot close. The
	 * `data-slot` and `onKeyDown` put the button in the arrow keys of the
	 * accordion. A custom header that sets its own `onKeyDown` composes this
	 * handler.
	 */
	triggerProps: AriaProps & {
		id: string
		'data-slot': 'accordion-trigger'
		onKeyDown: (event: KeyboardEvent) => void
	}
	panelProps: A11yDisclosure['panelProps']
}

const accordionItem = createContext<AccordionItemContextValue>('AccordionItem')

/** The state of the enclosing {@link AccordionItem}, which {@link useAccordionItem} reads. */
export const AccordionItemContext = accordionItem[0]

/**
 * Reads the enclosing {@link AccordionItem} state: its `value`, its open flag and
 * `toggle`, its `disabled` flag, and the a11y `triggerProps`/`panelProps` wiring.
 *
 * @remarks
 * Call it inside `<AccordionItem>`; it throws outside one. `<AccordionTrigger>`
 * and `<AccordionPanel>` use it. Use it to make a custom trigger or panel. A
 * custom trigger that spreads `triggerProps` takes part in the arrow keys of the
 * accordion, as an `<AccordionTrigger>` does.
 */
export const useAccordionItem = accordionItem[1]
