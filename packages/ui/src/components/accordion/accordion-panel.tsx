'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useOpenComplete } from '../../hooks/use-open-complete'
import { useFocusPanelReturn } from '../../primitives/focus/use-focus-panel-return'
import * as m from '../../primitives/motion/motion-elements'
import type { MountPresenceMotion } from '../../primitives/mount/mount-presence'
import { MountPresence } from '../../primitives/mount/mount-presence'
import { useMountHold } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/accordion'
import { useAccordion, useAccordionItem } from './context'

/**
 * Props for {@link AccordionPanel}. The animated `<div>` of the panel takes the
 * rest, except the keys that Motion gives a meaning of its own.
 */
export type AccordionPanelProps = Omit<
	ComponentProps<'div'>,
	'children' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
> & {
	children: ReactNode
}

/**
 * Collapsible region revealed by its {@link AccordionTrigger}. Animates its
 * height and its opacity, and honors reduced motion.
 *
 * @remarks
 * Carries `role="region"`, named by its header button, unless the accordion
 * sets `region={false}`. `className` lands on the inner body element, not the
 * animated wrapper. The other props land on the wrapper, which stamps
 * `data-open` while the section is open.
 *
 * The panel adds nothing to the intrinsic width of the accordion. In a host that
 * fits its content, such as a popover, the accordion thus keeps one width while
 * a section opens. The panel text wraps at that width. Content that cannot wrap,
 * such as a wide table, needs a width on the accordion.
 *
 * The panel clips its content only while its height moves. At rest, the panel
 * clips nothing. The `separated` item and the `outline` root clip at their
 * rounded border. A ring or a shadow that goes past the body padding is cut
 * there.
 *
 * Under the accordion's default `mount="active"` the panel is mounted only while
 * open, so reopening resets its state. `always` and `lazy` instead hold it in
 * `<Activity mode="hidden">`, with state preserved and effects torn down. Under
 * each policy it animates between its open and closed states in place, and
 * unmounts or drops into the hold once the closing height transition lands.
 * A close with the focus in the panel gives the focus to its header button.
 *
 * @see {@link AccordionTrigger}
 */
export function AccordionPanel({ className, children, ref, ...props }: AccordionPanelProps) {
	const { value, open, triggerProps, panelProps } = useAccordionItem()

	const { mount, onOpenComplete, onCloseComplete } = useAccordion()

	const hold = useMountHold(open, mount, { defer: true })

	// A close with the focus in the panel gives the focus to the header button.
	const returnRef = useFocusPanelReturn(open, (panel) =>
		panel.ownerDocument.getElementById(triggerProps.id),
	)

	const setPanel = useComposedRefs(ref, returnRef)

	// The arrival target the motion library hands back on the way in, compared by
	// identity; the preset is a module constant, so the identity holds. The section
	// names itself, because the root reports for every section through one callback.
	const { onAnimationComplete } = useOpenComplete(open, k.motion.animate, () =>
		onOpenComplete?.(value),
	)

	// The close lands on the same handler as the open. The motion library hands
	// back the preset's own `exit` target on the way out.
	const landed = (definition: unknown) => {
		if (definition === k.motion.exit) onCloseComplete?.(value)

		onAnimationComplete(definition)
	}

	// The consumer props spread first, so the wiring of the item and the motion
	// win.
	const panel = (motionProps: MountPresenceMotion) => (
		<m.div
			// No selector of the library reads this anchor, so it comes before the
			// spread, and a wrapper can replace it (CONVENTIONS.md §3.9).
			data-slot="accordion-panel"
			{...props}
			ref={setPanel}
			{...panelProps}
			{...motionProps}
			data-open={dataAttr(open)}
			className={cn(k().panel)}
		>
			<div className={cn(k().body, className)}>{children}</div>
		</m.div>
	)

	return (
		<MountPresence
			open={open}
			hold={hold}
			preset={k.motion}
			name="accordion-panel"
			onAnimationComplete={landed}
		>
			{panel}
		</MountPresence>
	)
}
