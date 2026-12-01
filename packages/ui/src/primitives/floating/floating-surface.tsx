'use client'

import {
	FloatingFocusManager,
	type FloatingFocusManagerProps,
	type FloatingRootContext,
} from '@floating-ui/react'
import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	type CSSProperties,
	type ReactNode,
	useCallback,
	useLayoutEffect,
	useRef,
} from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { DensityStep } from '../../core/density/steps'
import { k } from '../../recipes/kata/popover'
import { liveLayers } from '../../utilities/live-layer'
import { Density } from '../density'
import { PortalSurfaceContext } from '../portal/context'
import { Portal, type PortalProps } from '../portal/portal'

/**
 * Props for {@link FloatingSurface}: the floating-ui positioning handles
 * (`setFloating`, `floatingStyles`, `getFloatingProps`), the `open` /
 * `onExitComplete` presence pair, and the optional `trapFocusContext`.
 *
 * @internal
 */
export type FloatingSurfaceProps = {
	open: boolean
	setFloating: (node: HTMLElement | null) => void
	floatingStyles: CSSProperties
	getFloatingProps: (userProps?: object) => Record<string, unknown>
	/**
	 * Floating-ui root context; when set, a modal `FloatingFocusManager`
	 * traps Tab inside the surface while open.
	 */
	trapFocusContext?: FloatingRootContext
	/**
	 * Escape hatch: `FloatingFocusManager` props merged over the surface
	 * defaults, read only alongside `trapFocusContext`. Gate a conditional trap
	 * through `disabled` here, rather than by dropping `trapFocusContext`. The
	 * manager's presence decides the element type wrapping the surface, so
	 * withdrawing it mid-open remounts the live panel. A `disabled` manager
	 * renders neither guards nor listeners, leaving the DOM as it is untrapped.
	 */
	trapFocusProps?: Omit<FloatingFocusManagerProps, 'context' | 'children'>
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
 * Positioning shell shared by Tooltip, Popover, Menu, and Listbox surfaces. It owns the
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
 * `<body>`. `useFloatingPanel` then gives it back to the trigger. The focus
 * manager gives it back only when `trapFocusProps` sets `returnFocus`.
 *
 * @remarks Passing `trapFocusContext` wraps the open surface in a modal
 * `FloatingFocusManager` that traps Tab. It cedes initial focus and close-time
 * restore to the consuming panel hook, which `trapFocusProps` overrides
 * per-surface. A modal trap keeps the live layers of the document, such as the
 * toast viewport, out of the hidden page (`liveLayers`).
 *
 * The positioned wrapper carries `data-slot="floating-surface"`, and it stamps
 * `data-open` while the surface is open.
 *
 * An overlay that opens in the content of the surface is a part of the
 * surface. A press in it is not outside the surface, so a Dialog that opens
 * from a Popover does not close the Popover, and the Dialog stays.
 *
 * @internal
 */
export function FloatingSurface({
	open,
	setFloating,
	floatingStyles,
	getFloatingProps,
	trapFocusContext,
	trapFocusProps,
	onExitComplete,
	instant,
	density,
	className,
	style,
	children,
	ref,
	...rest
}: FloatingSurfaceProps) {
	const wrapperRef = useRef<HTMLDivElement | null>(null)

	const setWrapper = useComposedRefs<HTMLDivElement>(wrapperRef, setFloating, ref)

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
	// before the effect of `useFloatingPanel` that gives the focus back to the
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

	// A modal manager hides the page, but not the live layers (`liveLayers`), so
	// a toast that comes while the surface is open is spoken. The elements that
	// the caller gives stay inside too.
	const givenInside = trapFocusProps?.getInsideElements

	const insideElements =
		(trapFocusProps?.modal ?? true)
			? () => [...liveLayers(), ...(givenInside?.() ?? [])]
			: givenInside

	// `Density` sits above the portal, so an explicit step is the scope that the
	// portal host writes, and the children read the same step in context.
	return (
		<Density step={density}>
			<Portal open={open} instant={instant} onExitComplete={onExitComplete}>
				{trapFocusContext ? (
					// `returnFocus={false}`: `useFloatingPanel`'s reason-aware effect owns
					// the close restore, as in DatePickerContent. `initialFocus={-1}`: the
					// surface owns initial focus (the month picker seats it on the selected
					// cell), so the manager must not race it to the first tabbable. A
					// surface whose trap works the other way round (one that opens without
					// taking focus, like an interactive Tooltip) overrides both.
					<FloatingFocusManager
						context={trapFocusContext}
						modal
						returnFocus={false}
						initialFocus={-1}
						{...trapFocusProps}
						getInsideElements={insideElements}
					>
						{surface}
					</FloatingFocusManager>
				) : (
					surface
				)}
			</Portal>
		</Density>
	)
}
