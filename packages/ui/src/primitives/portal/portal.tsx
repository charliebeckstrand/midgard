'use client'

import { FloatingPortal } from '@floating-ui/react'
import { AnimatePresence } from 'motion/react'
import type { ReactNode } from 'react'
import { use, useEffectEvent, useId, useLayoutEffect, useState } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
import {
	closestFloatingPortal,
	publishPortalReference,
} from '../../utilities/floating-portal-registry'
import { findBreakpointFrame, useMountedBreakpointFrame } from '../breakpoint/context'
import { MotionRoot } from '../motion'
import { ScrollRegionContext } from '../virtual/context'
import type { PortalContainer } from './context'
import {
	PortalScopeContext,
	PortalSurfaceContext,
	usePortalContainer,
	usePortalScope,
} from './context'
import { PortalHost } from './portal-host'

/** Props for {@link Portal}. @internal */
export type PortalProps = {
	/**
	 * Whether the surface is open. Drives the enter, and (on the transition to
	 * `false`) the exit animation before the portal node is removed.
	 */
	open: boolean
	/**
	 * Explicit portal container; falls back to the ambient `<UIProvider>` node,
	 * then floating-ui's own root. A container that comes after the open mounts
	 * the surface again in it, so a value that the reader typed does not stay. A
	 * container that leaves does not move the surface.
	 * @see {@link usePortalContainer}
	 */
	container?: PortalContainer
	/**
	 * Whether a surface that is open in the server render is part of the page.
	 * The portal then renders it in place on the server and in the hydration
	 * render, so it paints with the server HTML. After hydration, it moves into
	 * the portal at rest, with no enter animation. Each later open plays the
	 * enter, and each close plays the exit.
	 *
	 * Only a surface that needs no measurement to place itself can paint before
	 * hydration. An overlay covers its frame, and a floating surface waits for its
	 * anchor.
	 *
	 * Two things in the caller can still keep the surface out of the first
	 * paint. A Suspense boundary above it that waits on the server sends it
	 * after the shell, in a hidden segment. React then shows it in a later
	 * frame. A surface after heavy content in the document can miss a paint of
	 * a document that the browser has not parsed to the end. Thus put no
	 * boundary above a surface that opens on the server, and put the surface
	 * before heavy content.
	 * @defaultValue false
	 */
	ssr?: boolean
	/**
	 * Whether the surface opens and closes with no motion, as a surface that
	 * replaces another one does. A menu that swaps one submenu for its sibling
	 * is an example. An open starts at rest. A close gives the value to the
	 * exit as the `custom` of `AnimatePresence`, so an exit that is a variant
	 * of it, such as `ugoki.popover`, ends at once. The value at the open and
	 * at the close applies.
	 * @defaultValue false
	 */
	instant?: boolean
	/**
	 * Gives the element that the surface opened from. A floating surface gives
	 * its trigger (`FloatingPositionResult.getReference`). Keep its identity
	 * stable: a new getter publishes again.
	 * @defaultValue The root node of the nearest surface (`PortalSurfaceContext`),
	 * or none on the page.
	 */
	reference?: () => Element | null
	/** Fires once the exit animation finishes and the portal node unmounts. */
	onExitComplete?: () => void
	/** The open surface, mounted while `open` and kept through its exit animation. */
	children: ReactNode
}

/**
 * Opens the portal scope of one mounted portal. A closed portal renders no
 * scope, so it holds no id.
 *
 * @internal
 */
function PortalScope({ children }: { children: ReactNode }) {
	const scope = useId()

	return (
		<PortalScopeContext value={scope}>
			<ScrollRegionContext value={false}>{children}</ScrollRegionContext>
		</PortalScopeContext>
	)
}

/**
 * Portal + presence mount cell shared by the floating and overlay shells: owns
 * the teleport ({@link usePortalContainer} → `FloatingPortal`), the
 * mount-only-while-open lifecycle, and the `AnimatePresence` exit under
 * {@link MotionRoot}. Consumers render their own surface as `children`.
 * `Portal` gates it on `open`, so nothing renders while closed and the
 * portal node is removed once the exit completes. A page of N closed surfaces
 * (a filter drawer per grid column, a tooltip per cell) therefore strands no
 * empty `[data-floating-ui-portal]` divs.
 *
 * @remarks Teleports through floating-ui's `FloatingPortal`, not React's
 * `createPortal`. A floating menu opened inside the surface therefore nests in
 * the portal context, rather than being stranded inert by a modal focus
 * manager's `markOthers`. Returns `null` on the server, except for an open
 * surface with `ssr` set.
 *
 * The teleport takes the surface out of the DOM subtree of the place that
 * opened it. Portal therefore renders the surface in a {@link PortalHost},
 * which writes the density and the direction of the scope.
 *
 * A surface that the portal moves out of a breakpoint frame reads the
 * breakpoints of the viewport, as its CSS does. A surface in a container in
 * the frame stays in the frame. A portal with no container in another portal
 * goes into the node of that portal, so it keeps the frame of that portal.
 *
 * Each portal also opens a portal scope (`usePortalScope`). A context that a
 * surface keeps to itself ends there, such as the button defaults of an alert.
 * The scroll region of the place that opened the surface ends there too
 * (`ScrollRegionContext`).
 *
 * Each portal publishes the element that its surface opened from
 * (`publishPortalReference`): the `reference` of a floating surface, else the
 * root node of the nearest surface. Every outside-press test (`isOutsidePress`)
 * reads it, so a press in a surface that opened from inside a Dialog, a Sheet,
 * or a panel is not outside that boundary. A surface that opened from the page
 * publishes nothing, and no boundary holds it. Before hydration, the surface
 * renders in place, containment answers, and the portal publishes nothing.
 *
 * A pnpm patch of `@floating-ui/react` keeps the portal node when an
 * `<Activity>` hides the surface, so the reveal does not remount it
 * (`overlay-activity-hold.test.tsx`). Remove the patch only when the upstream
 * portal keeps its node, or when the package vendors the portal and the focus
 * manager together. The focus manager reads the portal context for the Tab
 * order, so a vendored portal alone breaks that order.
 *
 * A Suspense boundary or an `<Activity>` above the surface can hide it during its
 * exit. When the boundary reveals it, the exit completes at once, without the
 * animation.
 *
 * The floating and overlay shells render through this portal, not in the top
 * layer of the `popover` attribute or of `showModal()`. A native close cannot
 * wait for an exit animation in each engine. `showModal()` does not lock the
 * scroll, and it makes the toasts inert. Examine this again when WebKit and
 * Firefox support `transition-behavior: allow-discrete` for `overlay`.
 *
 * @internal
 */
export function Portal({
	open,
	container,
	ssr = false,
	instant = false,
	reference,
	onExitComplete,
	children,
}: PortalProps) {
	const root = usePortalContainer(container)

	const parentSurface = use(PortalSurfaceContext)

	const getReference = reference ?? parentSurface

	const ambient = useMountedBreakpointFrame()

	const nested = usePortalScope() !== null

	// With no root, `FloatingPortal` puts the node in the node of the parent
	// portal, whose frame is the frame in context. Only a portal at the top
	// level goes to the body.
	const frame = root === null && nested ? ambient : findBreakpointFrame(ambient, root)

	// `mounted` flips on with `open` (adjusted during render) and off once the
	// exit animation completes, so a closed surface keeps no portal node in the DOM.
	const [mounted, setMounted] = useState(open)

	if (open && !mounted) setMounted(true)

	// `false` on the server and in the hydration render. No portal exists then.
	const hydrated = useHydrated()

	// Whether the next entrance is a restore, which plays no enter: a surface that
	// the page painted, first in place and then in the portal. Only the first
	// entrance can be: the closed portal unmounts its `AnimatePresence`, so each
	// open mounts a new one, and `initial` reads only at that mount.
	const [restore, setRestore] = useState(ssr && open && !hydrated)

	const handleExitComplete = () => {
		setMounted(false)

		setRestore(false)

		onExitComplete?.()
	}

	// A Suspense boundary or an `<Activity>` above the surface can hide it and then
	// reveal it. React runs the layout effects of the subtree again at the reveal, so
	// this effect runs again then. A hide during the exit stops the exit animation. At
	// the reveal, Motion plays the enter animation again, and `AnimatePresence` never
	// calls `onExitComplete`. The closed surface then stays on screen for all time. So
	// a reveal of a closed surface completes the exit here.
	const completeStoppedExit = useEffectEvent(() => {
		if (!open && mounted) handleExitComplete()
	})

	useLayoutEffect(() => {
		completeStoppedExit()
	}, [])

	// The host, which mounts in place before hydration and again in the portal
	// node after it. `FloatingPortal` makes its node a commit after the open, so
	// a callback ref gives the effect the host that is in the node.
	const [host, setHost] = useState<HTMLElement | null>(null)

	// An owner can close the surface in the commit that opens it, as an effect
	// that refuses the open does. The host then mounts for a closed surface, so
	// `AnimatePresence` has no child whose exit it can report. The exit completes
	// here.
	useLayoutEffect(() => {
		if (host) completeStoppedExit()
	}, [host])

	// `FloatingPortal` reads its root only as it makes its node, so a container
	// that mounts after the open does not get the surface. A new key then mounts
	// the portal again, in the container. The effect waits for the host, because a
	// `FloatingPortal` that unmounts before it renders its node leaves the node in
	// the page.
	const [portalKey, setPortalKey] = useState(0)

	useLayoutEffect(() => {
		if (!host || !root) return

		const portal = closestFloatingPortal(host)

		if (portal && portal.parentElement !== root) setPortalKey((key) => key + 1)
	}, [host, root])

	useLayoutEffect(() => {
		if (!host || !hydrated || !getReference) return

		const portal = closestFloatingPortal(host)

		if (!portal) return

		return publishPortalReference(portal, getReference)
	}, [host, hydrated, getReference])

	if (!mounted || (!hydrated && !ssr)) return null

	const surface = (
		<PortalHost ref={setHost} frame={frame}>
			<PortalScope>
				<MotionRoot>
					<AnimatePresence
						initial={!restore && !instant}
						custom={instant}
						onExitComplete={handleExitComplete}
					>
						{open && children}
					</AnimatePresence>
				</MotionRoot>
			</PortalScope>
		</PortalHost>
	)

	// In place until hydration. The move remounts the surface, which is still at rest.
	if (!hydrated) return surface

	return (
		<FloatingPortal key={portalKey} root={root ?? undefined}>
			{surface}
		</FloatingPortal>
	)
}
