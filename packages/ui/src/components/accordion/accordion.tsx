'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { queryItems, useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import type { Mount } from '../../primitives/mount'
import type { AccordionVariants } from '../../recipes/kata/accordion'
import { k } from '../../recipes/kata/accordion'
import { AccordionContext } from './context'
import type { MultipleProps, SingleProps } from './use-accordion-selection'
import { useAccordionSelection } from './use-accordion-selection'

/**
 * The header buttons of this accordion. `:scope` is the root that the roving hook queries from. A nested
 * accordion is in a panel and moves between its own headers, so the query leaves
 * out each trigger in a nested root. A closed panel under `always` or `lazy` keeps
 * its nested root in the DOM but hidden. The roving hook also skips a hidden
 * header, such as the header of an item that the consumer hides.
 */
const HEADER_SELECTOR = '[data-slot="accordion-trigger"]:not(:scope [data-slot="accordion"] *)'

/** The header buttons of {@link HEADER_SELECTOR} that are enabled. */
const TRIGGER_SELECTOR = `${HEADER_SELECTOR}:not(:disabled)`

/**
 * Props for {@link Accordion}. The `multiple` discriminant selects single- vs
 * multiple-open semantics and the matching `value`/`defaultValue`/`onValueChange`
 * shapes.
 */
export type AccordionProps = (SingleProps | MultipleProps) &
	AccordionVariants &
	Omit<ComponentProps<'div'>, 'value' | 'defaultValue' | 'onChange'> & {
		/**
		 * How item panels are held while closed.
		 *
		 * @remarks
		 * Defaults to `active`: a closed panel is unmounted, so reopening it
		 * resets whatever state it held. `always` mounts every panel up front and
		 * `lazy` mounts each on its first open. Either way a closed panel then
		 * rests in `<Activity mode="hidden">` with its state preserved and effects
		 * torn down. Prefer `lazy` over `always` for a long accordion: `always`
		 * pays every panel's first render before any of them is opened.
		 *
		 * @defaultValue 'active'
		 */
		mount?: Mount
		/**
		 * Makes each open panel a `region` landmark, named by its header button.
		 *
		 * @remarks
		 * A region helps a short accordion, where the panels are the main parts of
		 * the page. Each panel adds one landmark, so set it to `false` for an
		 * accordion of more than about six panels, or for one inside a page that has
		 * its own landmarks for these parts. The panels then have no role and no name,
		 * and the header buttons keep their `aria-controls`.
		 *
		 * @defaultValue true
		 */
		region?: boolean
		/**
		 * Fires when a section has finished opening and is at rest, with the `value` of the
		 * section that landed.
		 *
		 * A state change is not an arrival: `onValueChange` reports the flip, and the panel
		 * is still growing when it does. Use this to focus, measure, or start work that
		 * needs the section at its settled height. Never fires for a close, and never for a
		 * section that mounts already open. A single accordion's swap therefore reports only
		 * the section that opened, not the one it replaced.
		 *
		 * @see {@link DrawerPanelProps.onOpenComplete} for the panel family's form of this callback.
		 */
		onOpenComplete?: (value: string) => void
		/**
		 * Fires when a section has finished closing and is at its closed height, with the
		 * `value` of the section that closed.
		 *
		 * `onValueChange` reports the flip, and the panel is still shrinking when it does.
		 * Use this to remove or resize something next to the section only once it is
		 * closed. Never fires for an open, and never for a section that mounts already
		 * closed. A single accordion's swap therefore reports only the section that closed.
		 *
		 * @see {@link CollapseProps.onCloseComplete} for the same contract on one panel.
		 */
		onCloseComplete?: (value: string) => void
		children: ReactNode
	}

/**
 * A stack of sections that each expand and collapse. A single accordion keeps
 * at most one open (optionally `collapsible` to none); `multiple` allows any
 * number. Controlled via `value`/`onValueChange` or uncontrolled. `variant`
 * defaults to `'separated'`.
 *
 * @remarks
 * Each enabled header button is a Tab stop. Arrow keys also move focus between
 * enabled header buttons, and skip disabled ones. The container carries no ARIA
 * role, per the WAI-ARIA accordion pattern.
 *
 * @see {@link AccordionItem}
 * @see {@link AccordionTrigger}
 * @see {@link AccordionPanel}
 */
export function Accordion(props: AccordionProps) {
	// The selection props come out with the rest of the component's own props.
	// `useAccordionSelection` reads them off `props` whole. One left in the rest
	// reaches the `<div>`: `defaultValue` as the native attribute of that name,
	// and `collapsible` as an invalid one.
	const {
		variant,
		mount = 'active',
		region = true,
		onOpenComplete,
		onCloseComplete,
		className,
		children,
		ref: consumerRef,
		multiple: _multiple,
		value: _value,
		defaultValue: _defaultValue,
		onValueChange: _onValueChange,
		collapsible: _collapsible,
		...rest
	} = props

	const { openStore, toggle, collapsible } = useAccordionSelection(props)

	// A stable event, so the context memo does not key on the caller's callback. That
	// callback would otherwise be the one unstable member, and each item and panel
	// reads the value.
	const reportOpenComplete = useStableEvent((value: string) => {
		onOpenComplete?.(value)
	})

	const reportCloseComplete = useStableEvent((value: string) => {
		onCloseComplete?.(value)
	})

	const ref = useRef<HTMLDivElement>(null)

	// Roving reads `ref`, so a consumer `ref` joins it.
	const setRoot = useComposedRefs(ref, consumerRef)

	// Each header button runs the handler. The container has no role in the
	// WAI-ARIA accordion pattern, so the library puts no key handler on it. The
	// handler finds the buttons in the container.
	const handleTriggerKeyDown = useA11yRoving(ref, { itemSelector: TRIGGER_SELECTOR })

	// A header that turns disabled with the focus gives the focus to the next
	// enabled header, so the focus stays in the accordion and does not fall to
	// the body.
	const focusNextHeader = useStableEvent((from: HTMLElement) => {
		const headers = queryItems(ref.current, HEADER_SELECTOR)

		const start = headers.indexOf(from)

		const order = [...headers.slice(start + 1), ...headers.slice(0, start)]

		focusFromInput(order.find((header) => !header.matches(':disabled')))
	})

	const context = useMemo(
		() => ({
			variant: variant ?? 'separated',
			mount,
			region,
			openStore,
			toggle,
			collapsible,
			onOpenComplete: reportOpenComplete,
			onCloseComplete: reportCloseComplete,
			onTriggerKeyDown: handleTriggerKeyDown,
			focusNextHeader,
		}),
		[
			variant,
			mount,
			region,
			openStore,
			toggle,
			collapsible,
			reportOpenComplete,
			reportCloseComplete,
			handleTriggerKeyDown,
			focusNextHeader,
		],
	)

	return (
		<AccordionContext value={context}>
			<div
				{...rest}
				ref={setRoot}
				data-slot="accordion"
				className={cn(k({ variant }).base, className)}
			>
				{children}
			</div>
		</AccordionContext>
	)
}
