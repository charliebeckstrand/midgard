'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import { useFloatingRootContext } from '@floating-ui/react'
import { useComposedRefs, useIsPresent } from 'motion/react'
import type { ComponentProps, ReactElement, ReactNode, Ref, RefObject } from 'react'
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useImperativeHandle,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { CLOSED_OVERLAY_ATTRIBUTE } from '../../core/overlay/base'
import { useHydrated } from '../../hooks/use-hydrated'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useScrollLock } from '../../hooks/use-scroll-lock'
import { useStableEvent } from '../../hooks/use-stable-event'
import { k } from '../../recipes/kata/overlay'
import { isDimmedByOverlay, overlaysAbove, subscribeLayers } from '../../utilities/layer-stack'
import type { OverlayDim } from '../../utilities/overlay-dim'
import { createScrimDim } from '../../utilities/overlay-dim'
import type { PageDimHandle } from '../../utilities/page-dim'
import { createBackdropDim, createPageDim } from '../../utilities/page-dim'
import { FocusManager } from '../focus/focus-manager'
import { keepFocusOnClosePress } from '../focus/focus-press'
import { useFocusKeep } from '../focus/use-focus-keep'
import { useFocusReturn } from '../focus/use-focus-return'
import { useInitialFocus } from '../focus/use-initial-focus'
import { PortalSurfaceContext } from '../portal/context'
import { Portal } from '../portal/portal'
import { usePortalNestedOpen } from '../portal/use-portal-nested-open'
import { useOverlayAbsorb } from './use-overlay-absorb'
import { useOverlayContainer } from './use-overlay-container'
import { useOverlayKeyboard } from './use-overlay-keyboard'
import { useOverlayLayer } from './use-overlay-layer'

/**
 * Props for {@link Overlay}: the `open` / `onOpenChange` pair, the `modal` and
 * `backdrop` behavior flags, and the optional portal `container`,
 * `initialFocus` target.
 *
 * @internal
 */
export type OverlayProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/**
	 * Fires once the exit of a close completes and the portal node unmounts.
	 * A reopen during the exit stops the exit, so it does not fire then.
	 */
	onCloseComplete?: () => void
	/**
	 * Whether a press on the backdrop closes the overlay. A non-modal overlay
	 * has no backdrop that takes a press, so the flag then sets whether a
	 * pointer press outside the panel closes it.
	 * @defaultValue true
	 */
	dismissOnBackdrop?: boolean
	/**
	 * The surface of the panel. A glass panel dims the page more, as its
	 * translucent fill shows the page through it. @defaultValue 'flat'
	 */
	surface?: 'flat' | 'glass'
	/**
	 * Takes the dim, for a panel that moves it. The dim changes nothing while the
	 * overlay paints none. With no ref, it is whole while the overlay is on screen.
	 */
	dimRef?: Ref<OverlayDim | null>
	/** Where a single viewport overlay paints its dim. */
	dim?: 'page' | 'backdrop'
	/**
	 * How the box of an overlay fixed to the viewport follows the on-screen
	 * keyboard of a field in it. `follow` fits the box to the keyboard as it
	 * goes up and down, so a panel docked to an edge stays on that edge. `travel`
	 * fits the box as the keyboard goes up. When the keyboard starts to go down,
	 * the box travels back in one motion, to its full height or to the top of a
	 * shorter keyboard that replaces the first. Only the overlay of the focused
	 * field follows the keyboard. An overlay under it keeps its box, and it does
	 * not move when iOS pans the page.
	 * @defaultValue 'follow'
	 */
	keyboard?: 'follow' | 'travel'
	children: ReactNode
	/**
	 * Optional element to portal into. When provided, the overlay is scoped to this
	 * element (rendered with `absolute` positioning, no body scroll lock). The container
	 * must establish a positioning context (e.g. `position: relative`). The overlay
	 * clips its content to the box of the container, so the focus that moves into a
	 * sliding panel does not scroll the container.
	 *
	 * A modal overlay seals the box that it covers. With a container, it seals
	 * only the container. The rest of the page stays in the focus order, in the
	 * accessibility tree, and clickable. A work surface under persistent app
	 * chrome, such as a maximized drawer under a tab strip, thus keeps the chrome
	 * reachable. Give it a container that is the box under the chrome.
	 *
	 * A viewport frame with no `container` also seals only the frame, but Tab
	 * cycles in the panel, as in an overlay fixed to the viewport. The frame
	 * acts as a window, and no chrome of the app is outside it.
	 *
	 * @defaultValue `document.body` with full-viewport `fixed` positioning. In a
	 * viewport frame, such as an example of the docs with `viewport`, the frame.
	 */
	container?: HTMLElement | null
	/**
	 * Element to receive the focus when a modal overlay opens. A field that
	 * gets the focus opens the on-screen keyboard of a phone, so give it only
	 * for a field that the reader always types in first. A control in the
	 * overlay that has the focus at the open, such as a field with
	 * `autoFocus`, keeps it.
	 *
	 * The overlay calls the function at the focus, after the commit of the
	 * open. A function that gives no element focuses the root.
	 *
	 * @defaultValue the root of the overlay. Give the root the role of the
	 * dialog, as `PanelSurface` does.
	 */
	initialFocus?: () => HTMLElement | null | undefined
	/**
	 * Element to receive the focus when a modal overlay closes. Give it when
	 * the focus belongs elsewhere. Also give it when the element that had the
	 * focus as the overlay opened can be gone at the close.
	 *
	 * @defaultValue the element that had the focus as the overlay opened. When
	 * that element is gone, the focus goes into its nearest ancestor that is
	 * still in the page.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
	/**
	 * Modal overlays (the default) trap focus, move it into the panel on open,
	 * lock body scroll, and dim the page behind a blocking backdrop. Pass
	 * `false` for transient, pointer-driven surfaces that must not steal focus or
	 * block the page. A hover-revealed sheet is the example. The page is not dim
	 * unless `backdrop` is set. The page behind stays interactive, because the
	 * panel re-enables its own pointer events. Escape dismisses, and so does a
	 * pointer press outside the panel, unless `dismissOnBackdrop` is `false`.
	 * @defaultValue true
	 */
	modal?: boolean
	/**
	 * Dim the page independently of modality. A non-modal surface, such as a
	 * hover-revealed sheet, can opt in to blur and dim the page while staying
	 * interactive. The backdrop inherits the wrapper's `pointer-events-none`, so
	 * it never intercepts a press.
	 *
	 * The flag changes paint only. A modal overlay with `backdrop={false}` keeps
	 * a backdrop with no paint, so it still closes on a press outside the panel,
	 * unless `dismissOnBackdrop` is `false`.
	 *
	 * @defaultValue modal
	 */
	backdrop?: boolean
} & Omit<ComponentProps<'div'>, 'children'>

/**
 * Portaled backdrop-and-panel shell for modal surfaces (Dialog, Sheet,
 * Drawer). Manages focus trapping, body scroll lock, dismissal, and the
 * dimming backdrop; consumers render the panel as `children`.
 *
 * @remarks An overlay that is open in the server render is part of the page.
 * It renders in place on the server and in the hydration render, so it paints
 * with the server HTML. Hydration then moves it into its portal at rest, with
 * no enter animation, and the panel does not report an arrival. Until the
 * move, an ancestor with a `transform`, a `filter`, or `contain` is the
 * containing block of the overlay. The move mounts the panel again, so a value
 * that the reader types, or a scroll of the panel, before hydration does not
 * stay. A closed overlay renders nothing on the server.
 *
 * Renders into the explicit `container`, else the ambient `<UIProvider>` portal node, else
 * `document.body`. In a viewport frame, the frame is the container when no
 * `container` is given. A `container` scopes the overlay to that element
 * (`absolute`, no scroll lock). For transient pointer-driven surfaces,
 * `modal={false}` drops focus management, scroll lock, and the dim (unless
 * `backdrop` is set). A modal overlay seals the box that it covers: the page
 * for an overlay fixed to the viewport, or the `container`. Fires the overlay signal on open so
 * non-modal floats (tooltips) dismiss. A modal overlay, or one with a backdrop,
 * also hides each float that is anchored under it until its exit completes,
 * such as a tooltip that a caller holds open. A float anchored in the overlay
 * stays on top of it. A click on the backdrop stops at the
 * backdrop, so the React ancestors of the overlay do not receive it. A press on
 * the backdrop does not move the focus, so a focused field keeps its ring until
 * the click closes the overlay.
 *
 * An overlay that opens in the content of another overlay is a part of that
 * overlay. A press in it is not outside the other overlay, so a Dialog that
 * opens from a non-modal Sheet does not close the Sheet, and the Dialog stays.
 * When the other overlay closes, the overlay closes with it.
 *
 * A closed overlay is `inert` for its exit animation, so it takes no press and
 * no key. The body stays locked until the exit completes. A modal overlay
 * fixed to the viewport also stops the touch pans of the page (`touch-none`),
 * which the body lock does not stop on iOS. A scroll container in the panel
 * still scrolls. A modal overlay seals the page only while it is open, so the
 * page is in the accessibility tree for the exit. A modal overlay returns the
 * focus to the trigger when it closes, and the trigger takes no Enter and no
 * Space until the exit completes or the overlay opens again. A trigger in a
 * Popover gets the focus when the exit completes, because the Popover is hidden
 * until then. While a modal overlay is open, the focus stays in it when its
 * focused element unmounts.
 *
 * The portal carries the density scope and the direction of the place that
 * opened the overlay (see {@link Portal}), so the panel follows that place.
 *
 * An overlay fixed to the viewport dims the page itself, with a `filter` on
 * the elements of the page outside its box, and a layer of the same strength
 * over the fill of `<body>` (`core/overlay/base.ts`). A drawer without a keyboard
 * can use its backdrop instead. On iOS Chrome, a fixed scrim did not cover
 * the band that the on-screen keyboard uncovers as it moves, for one or two frames. The
 * filter is a part of the page, so the band shows dim too. An overlay that the server
 * painted open keeps its scrim until its exit completes or a second overlay dims
 * the page, so the server paint does not change at hydration. An overlay in a container paints its scrim
 * over the container.
 *
 * The panel moves the dim (`dimRef`), so the two show one motion. Until the dim is
 * whole, a mark on the page under it holds a change that came with the open, such
 * as the ring of a Map region that a pick selected (`useUnderOverlay`). The mark
 * therefore does not paint at full contrast for a frame and then dim.
 *
 * A double tap on a control that opens the overlay on one tap opens it on the
 * first tap. The second tap then does nothing in the overlay: it does not
 * close it from the backdrop, press a control in the panel, or move the focus.
 * A touch press is that second tap when it starts in the double-tap window
 * after the lift of the first tap, and near its point. Each other press acts,
 * so a tap on a control away from the first tap acts at once. Nothing waits for
 * the window.
 *
 * @internal
 */
export function Overlay({
	open: openProp,
	onOpenChange,
	onCloseComplete,
	dismissOnBackdrop = true,
	surface = 'flat',
	dimRef,
	dim: strategy = 'page',
	keyboard = 'follow',
	children,
	container: containerProp,
	initialFocus,
	returnFocusTo,
	modal = true,
	backdrop = modal,
	className,
	ref,
	...props
}: OverlayProps) {
	const open = usePortalNestedOpen(openProp)

	// The overlay places itself with CSS, so it takes the root context, which
	// has the open state and the elements that the focus manager reads, and no
	// position engine.
	const [floating, setFloating] = useState<HTMLElement | null>(null)

	const context = useFloatingRootContext({
		open,
		onOpenChange,
		elements: { reference: null, floating },
	})

	const container = useOverlayContainer(containerProp)

	// `Portal` owns the teleport and the mount-while-open lifecycle. An
	// explicit `container` scopes the overlay to that element (`absolute`, no
	// scroll lock); modal positioning and scroll lock key off `scoped`.
	const scoped = container != null

	const containerRef = useRef<HTMLDivElement>(null)

	const backdropRef = useRef<HTMLDivElement>(null)

	// An overlay that opens in the content counts as a part of this one.
	const getNode = useCallback(() => containerRef.current, [])

	// Whether the overlay is on screen: open, or closed and in its exit. The
	// scroll lock holds until the exit completes. A release during the exit
	// changes the overflow of the body, so the browser lays out and paints the
	// page again under the exit animation. That paint can decode the images of
	// the page again, and the animation then drops frames.
	const [present, setPresent] = useState(open)

	if (open && !present) setPresent(true)

	// An overlay fixed to the viewport dims the page, in place of a scrim.
	const { painter, mount, settle, getDim } = usePageDim({
		box: floating,
		backdropRef,
		open,
		active: backdrop && !scoped,
		surface,
		strategy,
	})

	const setPanel = useComposedRefs<HTMLDivElement>(setFloating, mount, containerRef, ref)

	useScrollLock(present && !scoped && modal)

	// A modal overlay moves the focus in itself, without a scroll of the page.
	// The focus manager thus takes no initial focus.
	useInitialFocus(modal ? floating : null, open, initialFocus)

	// A modal press outside the panel lands on the backdrop. With no paint, the
	// backdrop stays for that press alone. An overlay fixed to the viewport
	// always has a backdrop, because the backdrop has the height of the largest
	// viewport, and the keyboard layers read the keyboard from it.
	const hasBackdrop = backdrop || (modal && dismissOnBackdrop) || !scoped

	// Whether the current press started on the backdrop.
	const pressedRef = useRef(false)

	// A box fixed to the viewport keeps clear of the on-screen keyboard of a field
	// in it, and does not move for the keyboard of a layer above it.
	useOverlayKeyboard(floating, backdropRef, present && !scoped, keyboard === 'travel')

	useEffect(() => {
		// A press of an earlier open does not count for this one.
		if (open) pressedRef.current = false
	}, [open])

	// The layer covers the floats anchored in the box of the overlay. It holds a
	// change of the page under it, such as a selection that comes with the open,
	// until the dim covers the page.
	const { isPressTarget, arrive } = useOverlayLayer({
		open,
		// The node of the panel stays mounted until the exit completes.
		present: open || floating !== null,
		modal,
		backdrop,
		travels: dimRef != null,
		dismissOnBackdrop,
		container,
		node: getNode,
		initialFocus,
		close: () => onOpenChange(false),
	})

	// The panel moves the dim of the page, or the scrim of an overlay that paints one.
	useImperativeHandle<OverlayDim | null, OverlayDim>(dimRef, () => {
		const scrim = floating && backdrop && !painter ? backdropRef.current : null

		const dim = scrim ? createScrimDim(scrim) : getDim()

		return {
			hold: (share) => dim?.hold(share),
			travel: (shares, duration) => dim?.travel(shares, duration),
			// The panel arrives also with no dim, so a dim that comes later is whole.
			rest: () => {
				dim?.rest()

				arrive()
			},
		}
	}, [floating, backdrop, painter, getDim, arrive])

	// The overlay absorbs the second tap of the double tap that opened it.
	const absorb = useOverlayAbsorb(open)

	const inert = props.inert === true

	// A closed overlay stays on screen for its exit animation, and its subtree
	// keeps the handlers of the last open render. It must take no input in that
	// time. If it does, a second press runs an action again, and the backdrop
	// takes a press that is for the page below. `inert` stops the pointer and
	// the keyboard. `pointer-events: none` is not sufficient, because a panel
	// sets `pointer-events-auto` on itself.
	//
	// The effect writes to the node, not to a prop. `AnimatePresence` holds the
	// exiting subtree at the props of its last open render, so a prop keyed on
	// `open` never gets to it.
	//
	// `inert` moves the focus out of the panel, but Chromium does this in a
	// later task. Until then, a fast second Enter still clicks the focused
	// button. Thus the effect moves the focus to `<body>` at once.
	// `useFocusReturn` then gives the focus back after the commit.
	useLayoutEffect(() => {
		const node = containerRef.current

		if (!node) return

		node.toggleAttribute('inert', inert || !open)

		// The panel of a closed overlay wears no dim of an overlay above it (`core/overlay/base.ts`).
		node.toggleAttribute(CLOSED_OVERLAY_ATTRIBUTE, !open)

		if (open) return

		const active = node.ownerDocument.activeElement

		if (active instanceof HTMLElement && node.contains(active)) active.blur()
	}, [open, inert])

	const slots = k({ scoped, surface })

	const panel = (
		<div
			ref={setPanel}
			{...props}
			// The dim of an overlay above reads this anchor, so it comes after the spread (CONVENTIONS.md §3.9).
			data-slot="overlay"
			// A modal overlay focuses its root at the open (`useInitialFocus`).
			// A script focus only: Tab does not stop on the root.
			tabIndex={-1}
			// The second tap of the run stops in the capture phase, before the panel sees it.
			onPointerDownCapture={composeEventHandlers(
				props.onPointerDownCapture,
				absorb.onPointerDownCapture,
				{ checkForDefaultPrevented: false },
			)}
			onMouseDownCapture={composeEventHandlers(
				props.onMouseDownCapture,
				absorb.onMouseDownCapture,
				{ checkForDefaultPrevented: false },
			)}
			// A press that ends off the backdrop sends the backdrop no click, so its flag must
			// not stay for a later click. The handler calls the prop by hand: through
			// `composeEventHandlers`, the render would pass a closure that reads a ref,
			// and the React Compiler skips the component.
			onPointerUpCapture={(event) => {
				props.onPointerUpCapture?.(event)

				if (event.target !== backdropRef.current) pressedRef.current = false
			}}
			onClickCapture={composeEventHandlers(props.onClickCapture, absorb.onClickCapture, {
				checkForDefaultPrevented: false,
			})}
			onDoubleClickCapture={composeEventHandlers(
				props.onDoubleClickCapture,
				absorb.onDoubleClickCapture,
				{ checkForDefaultPrevented: false },
			)}
			// On iOS, the on-screen keyboard makes the visual viewport smaller than the
			// page, and a touch pans the page under a modal overlay. The body lock does
			// not stop this pan. `touch-none` stops it. A scroll container in the panel
			// still scrolls, because the touch action of each element up to its scroll
			// container sets the gesture.
			className={cn(
				slots.base,
				'outline-none',
				!modal && 'pointer-events-none',
				modal && !scoped && 'touch-none',
				className,
			)}
		>
			{hasBackdrop && (
				<div
					ref={backdropRef}
					data-slot="overlay-backdrop"
					className={backdrop && !painter ? slots.backdrop : 'absolute inset-0'}
					// React carries a click in the portal up the component tree, and each
					// panel stops its own clicks. The backdrop stops its clicks too. If it
					// did not, the press that dismisses a menu sheet would also click the
					// grid row that holds the menu.
					// A press on the backdrop closes the overlay only when the layer stack
					// gives the press to it. A press outside a menu in the overlay goes
					// to the menu, so it closes the menu and not the overlay.
					onPointerDown={(event) => {
						pressedRef.current = isPressTarget(event.nativeEvent)
					}}
					onPointerCancel={() => {
						pressedRef.current = false
					}}
					// The backdrop cannot take the focus, so the default action of a
					// `mousedown` on it gives the focus to the root of the overlay. A
					// focused field then loses its ring while the button is down, and a
					// press that moves off the backdrop leaves the focus on the root. As
					// for each close control (`cloneCloseControl`), the focus stays where
					// it is until the click closes the overlay.
					onMouseDown={keepFocusOnClosePress}
					onClick={(event) => {
						event.stopPropagation()

						const pressed = pressedRef.current

						pressedRef.current = false

						// A click closes only for a press that started on the backdrop and
						// went to the overlay. On iOS, the tap that opens an overlay on its
						// lift still sends its click after the overlay is up, and that click
						// lands on the backdrop. A click from a script has no press
						// (`detail` 0), so it closes.
						if (dismissOnBackdrop && (pressed || event.detail === 0)) onOpenChange(false)
					}}
					aria-hidden="true"
				/>
			)}
			<PortalSurfaceContext value={getNode}>{children}</PortalSurfaceContext>
		</div>
	)

	return (
		<Portal
			open={open}
			container={container}
			ssr
			onExitComplete={() => {
				setPresent(false)

				settle()

				onCloseComplete?.()
			}}
		>
			{modal ? (
				<OverlayFocus
					container={container}
					tabOut={containerProp != null}
					context={context}
					floating={floating}
					returnFocusTo={returnFocusTo}
				>
					{panel}
				</OverlayFocus>
			) : (
				panel
			)}
		</Portal>
	)
}

/**
 * Dims the page outside `box` while `active`, at the strength `surface`, until the
 * overlay leaves the page.
 *
 * @remarks An overlay that the server painted open keeps its scrim until its
 * exit completes, so the page that the server painted does not change at
 * hydration. `settle` ends this, at the end of the exit. A second overlay that
 * dims the page ends it sooner.
 *
 * A filter on a large page can take a full paint before the first step of
 * the slide. With the `backdrop` strategy, the backdrop paints the dim
 * (`createBackdropDim`). When a second overlay dims the page too, the page takes the
 * dim until the end of the exit, so the stack dims it once.
 *
 * @returns The painter of the dim, or `null` while the overlay paints a scrim or no
 * dim, the ref that picks the painter as the box mounts, the call for the end of the
 * exit, and the dim.
 * @internal
 */
function usePageDim({
	box,
	backdropRef,
	open,
	active,
	surface,
	strategy,
}: {
	box: HTMLElement | null
	backdropRef: RefObject<HTMLElement | null>
	open: boolean
	active: boolean
	surface: 'flat' | 'glass'
	strategy: 'page' | 'backdrop'
}) {
	const hydrated = useHydrated()

	const readReducedMotion = usePrefersReducedMotionReader()

	const [picked, setPicked] = useState<'restored' | 'backdrop' | 'page'>(
		open && !hydrated ? 'restored' : 'page',
	)

	// Choose once, when the box mounts. A change of the motion setting must
	// not move a dim in progress. A backdrop over a page that another overlay
	// dims would dim that page twice.
	const mount = useStableEvent((node: HTMLElement | null) => {
		if (!node || picked === 'restored') return

		const fits =
			strategy === 'backdrop' &&
			!readReducedMotion() &&
			// A second overlay can mount in this commit, before it marks the page.
			node.ownerDocument.querySelectorAll('[data-slot="overlay"]').length === 1

		setPicked(fits ? 'backdrop' : 'page')
	})

	const painter = active && picked !== 'restored' ? picked : null

	const currentSurface = useEffectEvent(() => surface)

	const handleRef = useRef<PageDimHandle | null>(null)

	// The page as the box mounts. When a second overlay moves the dim from the
	// backdrop to the page, that overlay is in the document, and it is not under
	// this one.
	const pageRef = useRef<Element[]>([])

	useLayoutEffect(() => {
		pageRef.current = box ? outside(box) : []
	}, [box])

	useLayoutEffect(() => {
		if (!painter || !box) return

		const backdrop = painter === 'backdrop' ? backdropRef.current : null

		const handle = backdrop
			? createBackdropDim(backdrop, currentSurface())
			: createPageDim(pageRef.current, box, currentSurface())

		handleRef.current = handle

		return () => {
			handle.release()

			handleRef.current = null
		}
	}, [painter, box, backdropRef])

	// The backdrop of this overlay and the page dim of a second one would dim the page
	// twice. The second overlay can open before the slide of the first one ends.
	// The exit of a restored overlay fades its scrim, so that overlay keeps its dim.
	const shares = picked === 'backdrop' || (picked === 'restored' && open)

	useLayoutEffect(() => {
		if (!active || !box || !shares) return

		return subscribeLayers(() => {
			if (isDimmedByOverlay(box)) setPicked('page')
		})
	}, [active, box, shares])

	useLayoutEffect(() => {
		handleRef.current?.set(surface)
	}, [surface])

	const getDim = useCallback(() => handleRef.current, [])

	return {
		painter,
		mount,
		settle: () => setPicked((last) => (last === 'restored' ? 'page' : last)),
		getDim,
	}
}

/**
 * The elements of the page outside `box`: the siblings of `box` and of each of
 * its ancestors, up to `<body>`. A trap that counts them as part of the surface
 * seals only the content of `box`.
 *
 * @internal
 */
function outside(box: Element): Element[] {
	const elements: Element[] = []

	const body = box.ownerDocument.body

	for (let node = box; node !== body && node.parentElement; node = node.parentElement) {
		for (const sibling of node.parentElement.children) {
			if (sibling !== node) elements.push(sibling)
		}
	}

	return elements
}

/**
 * Wraps the overlay panel in a modal `FocusManager`, which traps focus
 * and seals the page while the overlay is present. `useInitialFocus` moves
 * the focus in on open, `useFocusKeep` keeps it in while the overlay is
 * open, and `useFocusReturn` gives it back at the close.
 * Only a modal overlay renders it. A non-modal surface renders bare: no trap,
 * no initial-focus steal, no focus return. Focus stays where it is.
 *
 * @internal
 */
function OverlayFocus({
	container,
	tabOut,
	context,
	floating,
	returnFocusTo,
	children,
}: {
	/** The box that the overlay covers, or none for the viewport. */
	container: HTMLElement | null | undefined
	/** Whether Tab can leave the panel for the page outside the container. */
	tabOut: boolean
	context: FloatingRootContext
	/** The panel of the overlay, the floating element of `context`. */
	floating: HTMLElement | null
	returnFocusTo: RefObject<HTMLElement | null> | undefined
	children: ReactElement
}) {
	// An overlay fixed to the viewport seals the whole page. The focus guards
	// bounce a Tab at the edge of the panel back inside, and the page is
	// `aria-hidden`.
	//
	// An overlay in a container seals only the container. `inside` gives the
	// page outside the container to the trap as part of the surface, so the
	// trap does not mark it. The trap marks the covered content `inert`, not
	// `aria-hidden` (`outsideInert`), so the tab order skips that content, and a
	// press does not get to it.
	//
	// `inside` also gives the overlays above this one. An overlay that mounts later
	// comes after the marks, but two overlays that the page opens with mount at once.
	//
	// The Tab guards depend on the source of the container. A `container` of
	// the caller is the box under the chrome of an app, such as a tab strip, so
	// Tab must get to the chrome (`tabOut`). The trap has no guards, and the tab
	// order runs in DOM order out of the panel, through the page, and back. A
	// viewport frame acts as a window, so the guards bounce a Tab at the edge of
	// the panel back inside, as for an overlay fixed to the viewport.
	const scoped = container != null

	// The focus manager seals the page only while the overlay is present
	// (`FocusManager`), and the keep holds the focus in it only for that time.
	// `useFocusReturn` gives the focus back at the close.
	const present = useIsPresent()

	useFocusKeep(present ? floating : null, { returnsFocus: true })

	useFocusReturn(returnFocusTo)

	return (
		<FocusManager
			context={context}
			mode="modal"
			inside={() => [
				...(scoped ? outside(container) : []),
				...(floating ? overlaysAbove(floating) : []),
			]}
			outsideInert={scoped}
			tabOut={tabOut}
		>
			{children}
		</FocusManager>
	)
}
