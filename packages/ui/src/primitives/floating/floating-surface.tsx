'use client'

import { FloatingFocusManager, type FloatingRootContext } from '@floating-ui/react'
import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	type CSSProperties,
	type ReactNode,
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { DensityStep } from '../../core/density/steps'
import { k } from '../../recipes/kata/popover'
import { liveLayers } from '../../utilities/live-layer'
import { Density } from '../density'
import { focusArrival } from '../focus/focus-arrival'
import { PortalSurfaceContext } from '../portal/context'
import { Portal, type PortalProps } from '../portal/portal'

/**
 * How a {@link FloatingSurface} manages the focus while it is open.
 *
 * - `'modal'`: Tab cycles in the surface, and the page outside is hidden from
 *   assistive tech.
 * - `'tab-order'`: the surface is in the tab order right after its trigger. Tab
 *   goes from the trigger into the surface, and from the surface on to the
 *   element after the trigger.
 * - `'off'`: the manager stays mounted but does nothing. Use it to turn a
 *   manager off for a time. A manager that goes away remounts the live panel.
 *
 * @internal
 */
export type FloatingSurfaceFocus = 'modal' | 'tab-order' | 'off'

/**
 * Props for {@link FloatingSurface}: the floating-ui positioning handles
 * (`setFloating`, `reference`, `floatingStyles`, `getFloatingProps`), the `open` /
 * `onExitComplete` presence pair, and the focus options (`focusContext`,
 * `focus`, `initialFocus`, `inside`).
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
	 * Floating-ui root context. When set, a `FloatingFocusManager` manages the
	 * focus of the surface while it is open, as `focus` tells.
	 */
	focusContext?: FloatingRootContext
	/**
	 * How the manager manages the focus. Read only with `focusContext`.
	 * @defaultValue 'modal'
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
	/**
	 * Gives the elements outside the surface that a `'modal'` surface keeps
	 * reachable, as the live layers of the document are.
	 */
	inside?: () => Element[]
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
 * `<body>`. `useFloatingFocusReturn` then gives it back to the trigger. That is the
 * one return path: the focus manager gives back nothing.
 *
 * @remarks Passing `focusContext` wraps the open surface in a
 * `FloatingFocusManager` that `focus` sets. The manager moves no focus. The
 * surface gives the arrival focus (`initialFocus`) through `focusArrival`, so
 * the focus ring follows the last input (`focusFromInput`). A modal manager
 * keeps the live layers of the document, such as the toast viewport, out of
 * the hidden page (`liveLayers`).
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
	reference,
	floatingStyles,
	getFloatingProps,
	focusContext,
	focus = 'modal',
	initialFocus,
	inside,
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

	const modal = focus === 'modal'

	// A modal manager hides the page, but not the live layers (`liveLayers`), so
	// a toast that comes while the surface is open is spoken. The elements that
	// the caller gives stay inside too.
	const insideElements = modal ? () => [...liveLayers(), ...(inside?.() ?? [])] : inside

	// `Density` sits above the portal, so an explicit step is the scope that the
	// portal host writes, and the children read the same step in context.
	return (
		<Density step={density}>
			<Portal open={open} reference={reference} instant={instant} onExitComplete={onExitComplete}>
				{focusContext ? (
					// The manager moves no focus. `initialFocus={-1}`: the surface gives the
					// arrival focus. `returnFocus={false}`: `useFloatingFocusReturn` gives the focus
					// back at the close, by the reason of the close. `'off'` keeps the
					// manager mounted, so a change of mode does not remount the panel. A
					// disabled manager renders neither guards nor listeners.
					<FloatingFocusManager
						context={focusContext}
						modal={modal}
						disabled={focus === 'off'}
						initialFocus={-1}
						returnFocus={false}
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
