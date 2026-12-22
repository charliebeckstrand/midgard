'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { DensityStep } from '../../core/density/steps'
import { k } from '../../recipes/kata/popover'
import { Density } from '../density/context'
import { focusArrival } from '../focus/focus-arrival'
import type { FocusManagerMode } from '../focus/focus-manager'
import { FocusManager } from '../focus/focus-manager'
import { PortalSurfaceContext } from '../portal/context'
import type { PortalProps } from '../portal/portal'
import { Portal } from '../portal/portal'
import { usePortalNestedOpen } from '../portal/use-portal-nested-open'

/**
 * The focus options of a {@link FloatingSurface}.
 *
 * @internal
 */
export type FloatingSurfaceFocus = {
	/** The floating-ui root context of the surface. */
	context: FloatingRootContext
	/** How the manager manages the focus ({@link FocusManagerMode}). */
	mode: FocusManagerMode
	/**
	 * Gives the elements outside the surface that a `'modal'` surface keeps
	 * reachable, as the live layers of the document are.
	 */
	inside?: () => Element[]
}

/**
 * Props for {@link FloatingSurface}: the floating-ui positioning handles
 * (`setFloating`, `reference`, `floatingStyles`, `getFloatingProps`), the `open` /
 * `onExitComplete` presence pair, and the focus options (`focus`,
 * `initialFocus`).
 *
 * @internal
 */
export type FloatingSurfaceProps = {
	open: boolean
	setFloating: (node: HTMLElement | null) => void
	/**
	 * Gives the element that the surface opened from: the
	 * `getReference` of the position engine. The portal publishes it, so a
	 * press in the surface is not outside the place that opened it.
	 */
	reference: () => Element | null
	floatingStyles: CSSProperties
	getFloatingProps: (userProps?: object) => Record<string, unknown>
	/**
	 * The focus manager of the surface. When set, a {@link FocusManager} manages
	 * the focus of the surface while it is present, as `mode` tells. Omit it
	 * for a surface that does not manage the focus.
	 */
	focus?: FloatingSurfaceFocus
	/**
	 * The arrival focus of the surface. Each open moves the focus into the
	 * surface by the one rule of floating panels (`focusArrival`): a focus that
	 * is already in the surface stays. Otherwise the focus goes to the element
	 * that the function gives, else to the surface. Omit it for a surface that
	 * opens without the focus, or whose content seats the focus itself.
	 *
	 * @param surface - The positioned wrapper of the surface.
	 */
	initialFocus?: (surface: HTMLElement) => HTMLElement | null
	onExitComplete?: () => void
	/**
	 * Whether the surface opens and closes with no motion, as a surface that
	 * replaces another one does ({@link PortalProps.instant}).
	 * @defaultValue false
	 */
	instant?: boolean
	/**
	 * The density step. Omit it to take the step of the scope of the place that
	 * opened the surface, which the portal carries. A step makes the surface a
	 * density scope: the portal host writes it as `data-density`, and the
	 * density context opens around the children.
	 */
	density?: DensityStep
	children: ReactNode
} & Omit<ComponentProps<'div'>, 'children'>

/**
 * Positioning shell shared by Tooltip, Popover, Menu, Listbox, DatePicker, and
 * ColorPicker surfaces, and by the edit column of a Grid cell. It owns the
 * positioned wrapper that receives the floating-ui reference over a
 * {@link Portal}. That portal handles the teleport, the mount-while-open
 * lifecycle, and the exit animation. Consumers render the animated inner
 * surface as `children`.
 *
 * The portal carries the density scope and the direction of the trigger (see
 * {@link Portal}), so the surface follows the scope of its trigger.
 *
 * A closed surface is `inert` for its exit animation, so it takes no press and
 * no key. When the surface closes with the focus in it, the focus goes to
 * `<body>`. `useFloatingFocusReturn` then gives it back to the trigger. That is the
 * one return path: the focus manager gives back nothing.
 *
 * @remarks Passing `focus` wraps the surface in a {@link FocusManager} that
 * `focus.mode` sets. The manager turns off at the close, so the page is not
 * sealed and has no Tab guards through the exit. The manager moves no focus.
 * The surface gives the arrival focus (`initialFocus`) through
 * `focusArrival`, so the focus ring follows the last input and the target
 * (`focusFromInput`).
 *
 * The positioned wrapper carries `data-slot="floating-surface"`, and it stamps
 * `data-open` while the surface is open.
 *
 * An overlay that opens in the content of the surface is a part of the
 * surface. A press in it is not outside the surface, so a Dialog that opens
 * from a Popover does not close the Popover, and the Dialog stays. A surface
 * in the content of another surface closes with that surface.
 *
 * @internal
 */
export function FloatingSurface({
	open: openProp,
	setFloating,
	reference,
	floatingStyles,
	getFloatingProps,
	focus,
	initialFocus,
	onExitComplete,
	instant,
	density,
	className,
	style,
	children,
	ref,
	...rest
}: FloatingSurfaceProps) {
	const open = usePortalNestedOpen(openProp)

	const wrapperRef = useRef<HTMLDivElement | null>(null)

	// State too, not only a ref: the wrapper attaches inside the portal a commit
	// after `open` turns true, and the arrival focus must run when it attaches.
	const [wrapper, setWrapperNode] = useState<HTMLDivElement | null>(null)

	const setWrapper = useComposedRefs<HTMLDivElement>(wrapperRef, setWrapperNode, setFloating, ref)

	// An overlay that opens in the content counts as a part of this surface.
	const getNode = useCallback(() => wrapperRef.current, [])

	const inert = rest.inert === true

	// A closed surface stays on screen for its exit animation, and its subtree
	// keeps the handlers of the last open render. A surface that closed before
	// the engine placed it, such as a menu panel that the pointer swept past,
	// sits at the origin of the wrapper, over the surface it came from. Thus the
	// surface must take no input when it closes. If it does, it takes the hovers
	// and presses for the page below, and a second Enter runs a row again.
	// `inert` stops the pointer and the keyboard, as in `Overlay`.
	//
	// The effect writes to the node, not to a prop. `AnimatePresence` holds the
	// exiting subtree at the props of its last open render, so a prop keyed on
	// `open` never gets to it. The effect runs in the render of the parent, and
	// the node is still there.
	//
	// `inert` moves the focus out of the surface, but Chromium does this in a
	// later task. Until then, a fast second Enter still clicks the focused row.
	// Thus the effect moves the focus to `<body>` at once. A layout effect runs
	// before the effect of `useFloatingFocusReturn` that gives the focus back to the
	// trigger, so that effect does not compete with the move.
	useLayoutEffect(() => {
		const node = wrapperRef.current

		if (!node) return

		node.toggleAttribute('inert', inert || !open)

		// The same holds for `data-open`, so the close drops it at once (CONVENTIONS.md §3.11).
		node.toggleAttribute('data-open', open)

		if (open) return

		const active = node.ownerDocument.activeElement

		if (active instanceof HTMLElement && node.contains(active)) active.blur()
	}, [open, inert])

	// An effect event: the target can be a new function on each render, and only
	// an open or a new wrapper moves the focus.
	const arrive = useEffectEvent((node: HTMLElement) => {
		if (initialFocus) focusArrival(node, initialFocus)
	})

	// A passive effect, so it runs after the layout effect above drops `inert`
	// on a reopen, and after React focuses a control with `autoFocus`.
	useEffect(() => {
		if (open && wrapper) arrive(wrapper)
	}, [open, wrapper])

	const surface = (
		<div
			ref={setWrapper}
			data-slot="floating-surface"
			// The position keys carry the placement, so they come after the caller
			// style (CONVENTIONS.md §3.9).
			style={style ? { ...style, ...floatingStyles } : floatingStyles}
			className={cn(k().portal, className)}
			// Routed through getFloatingProps so consumer handlers compose
			// with floating-ui's own instead of being overwritten.
			{...getFloatingProps(rest)}
			data-open={dataAttr(open)}
		>
			<PortalSurfaceContext value={getNode}>{children}</PortalSurfaceContext>
		</div>
	)

	// `Density` sits above the portal, so an explicit step is the scope that the
	// portal host writes, and the children read the same step in context.
	return (
		<Density step={density}>
			<Portal open={open} reference={reference} instant={instant} onExitComplete={onExitComplete}>
				{focus ? (
					// `'off'` keeps the manager mounted, so a change of mode does not
					// remount the surface.
					<FocusManager context={focus.context} mode={focus.mode} inside={focus.inside}>
						{surface}
					</FocusManager>
				) : (
					surface
				)}
			</Portal>
		</Density>
	)
}
