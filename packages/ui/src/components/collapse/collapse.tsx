'use client'

import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useMemo } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useA11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import { useControllableFlag } from '../../hooks/use-controllable'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { Mount } from '../../primitives/mount'
import { useInactiveMounted } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/collapse'
import { CollapseContext } from './context'

/** Props for {@link Collapse}. */
export type CollapseProps = Omit<ComponentProps<'div'>, 'children'> & {
	/**
	 * Initial open state when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/**
	 * Controlled open state. Pair it with `onOpenChange`.
	 *
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/** Fires when the open state changes. */
	onOpenChange?: (open: boolean) => void
	/**
	 * Fires when the panel has finished opening and is at rest: after the height
	 * transition lands, or at once on the open when `animate` is `false`.
	 *
	 * A state change is not an arrival: `onOpenChange` reports the flip, and the panel
	 * is still growing when it does. Use this to focus, measure, or start work that
	 * needs the panel at its settled height. Never fires for a close, and never for a
	 * panel that mounts already open.
	 *
	 * @see {@link DrawerPanelProps.onOpenComplete} for the panel family's form of this callback.
	 */
	onOpenComplete?: () => void
	/**
	 * Fires when the panel has finished closing: after the height transition
	 * lands, or at once on the close when `animate` is `false`.
	 *
	 * `onOpenChange` reports the flip, and the panel is still shrinking when it
	 * does. Use this to remove or resize something next to the panel only once
	 * the panel is at its closed height. Never fires for an open, and never for a
	 * panel that mounts already closed.
	 */
	onCloseComplete?: () => void
	/**
	 * Animation style for the panel. `'fade'` animates height and opacity.
	 * `'slide'` animates height and moves the content down with the panel edge.
	 * `false` disables the animation.
	 * @defaultValue 'fade'
	 */
	animate?: 'fade' | 'slide' | false
	/**
	 * How the panel is held while closed.
	 *
	 * @remarks
	 * Defaults to `active`: the panel is unmounted while closed, so reopening
	 * resets whatever state it held. `always` mounts it up front, and `lazy` on
	 * first open. Either way a closed panel then rests in
	 * `<Activity mode="hidden">` with its state preserved and effects torn down.
	 * It drops into the hold once the close animation lands.
	 *
	 * @defaultValue 'active'
	 */
	mount?: Mount
	children: ReactNode
}

/**
 * A panel that opens and closes with an animation. Drives state controllably
 * via `open`/`onOpenChange` or uncontrolled via `defaultOpen`, wires
 * `aria-expanded`/`aria-controls` through {@link useCollapseContext}, and
 * honors reduced-motion. The `aria-controls` names the panel only while the
 * panel is in the DOM. Compose `<CollapseTrigger>` and `<CollapsePanel>` as
 * children for full control over placement.
 *
 * @see {@link CollapseTrigger}
 * @see {@link CollapsePanel}
 */
export function Collapse({
	defaultOpen = false,
	open: openProp,
	onOpenChange,
	onOpenComplete,
	onCloseComplete,
	animate = 'fade',
	mount = 'active',
	children,
	className,
	...props
}: CollapseProps) {
	const [open, setOpen] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const toggle = useCallback(() => setOpen(!open), [open, setOpen])

	const inactiveMounted = useInactiveMounted(mount)

	// An open panel is in the DOM. A closed panel is in the DOM only under
	// `mount="always"`, and only after hydration, because the server markup
	// does not hold it.
	const { triggerProps, panelProps } = useA11yDisclosure({
		expanded: open,
		present: open || inactiveMounted,
	})

	// A stable event, so the context memo does not key on the caller's callback. That
	// callback would otherwise be the one unstable member, and each consumer would
	// render again on each parent render.
	const reportOpenComplete = useStableEvent(() => {
		onOpenComplete?.()
	})

	const reportCloseComplete = useStableEvent(() => {
		onCloseComplete?.()
	})

	const value = useMemo(
		() => ({
			open,
			toggle,
			animate,
			mount,
			onOpenComplete: reportOpenComplete,
			onCloseComplete: reportCloseComplete,
			triggerProps,
			panelProps,
		}),
		[
			open,
			toggle,
			animate,
			mount,
			reportOpenComplete,
			reportCloseComplete,
			triggerProps,
			panelProps,
		],
	)

	return (
		<CollapseContext value={value}>
			<div
				{...props}
				data-slot="collapse"
				data-open={dataAttr(open)}
				className={cn(k().base, className)}
			>
				{children}
			</div>
		</CollapseContext>
	)
}
