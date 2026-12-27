'use client'

import { AnimatePresence } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { isVirtualClick } from '../../core/virtual-click'
import { useHydrated } from '../../hooks/use-hydrated'
import { useResponsiveValueIn } from '../../hooks/use-responsive-value'
import { findBreakpointFrame, useMountedBreakpointFrame } from '../../primitives/breakpoint/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { MotionRoot } from '../../primitives/motion'
import { usePortalContainer } from '../../primitives/portal/context'
import { PortalHost } from '../../primitives/portal/portal-host'
import { k } from '../../recipes/kata/toast'
import { subscribeDocumentEvent } from '../../utilities/document-listener'
import { lastInputEvent, lastInputIsPointer, lastPressWithin } from '../../utilities/last-input'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import type { Responsive } from '../../utilities/responsive'
import { adaptive, withInitial } from '../../utilities/responsive'
import { getTabbableElements } from '../../utilities/tabbable'
import { useToastViewport } from './context'
import { ToastAlert } from './toast-alert'
import type { ToastPosition } from './types'

/**
 * The default `position` of a `Toast`: the full bottom edge on a compact viewport,
 * and the bottom right corner from it.
 */
export const TOAST_POSITION = adaptive({
	compact: 'bottom',
	medium: 'bottom-right',
}) satisfies Responsive<ToastPosition>

const messages = defineMessages({
	notifications: {
		id: 'ui.toast.notifications',
		defaultMessage: 'Notifications',
		description: 'The name of the region that holds the toasts.',
	},
})

/** True for an F8 with no modifier key that no handler canceled first. @internal */
function isPlainF8(event: KeyboardEvent) {
	if (event.key !== 'F8' || event.defaultPrevented) return false

	return !(hasBrowserModifier(event) || event.shiftKey)
}

/**
 * The first control of the newest toast that has one. The viewport gets the
 * newest toast first, so the first item of the list is the newest.
 * @internal
 */
function firstControlOfNewest(viewport: HTMLElement | null) {
	// An `inert` item is a toast that leaves.
	for (const item of viewport?.querySelectorAll(':scope > ol > li:not([inert])') ?? []) {
		const target = getTabbableElements(item)[0]

		if (target) return target
	}

	return undefined
}

/** Props for {@link Toast}. */
export type ToastProps = {
	/**
	 * Where the toast stack anchors: a corner, or a full `top` or `bottom` edge.
	 * A `start` or `end` corner follows the reading direction. A per-breakpoint
	 * map sets the position from each breakpoint, mobile-first. A single value
	 * sets it at each width.
	 * @defaultValue {@link TOAST_POSITION}
	 */
	position?: Responsive<ToastPosition>
}

/**
 * The area that shows the toast messages of the surrounding `<ToastProvider>`.
 * It renders into a portal at the configured viewport position. Drop one
 * anywhere inside the provider's subtree (e.g. the app shell); it need not sit
 * next to `useToast()` callers.
 *
 * @remarks The viewport is not itself a live region. Each toast maps its
 * severity to politeness via its own `role`. `warning` and `error` interrupt as
 * `alert`. Everything else queues as `status`, and is mirrored through a
 * persistent announcer on mount (WCAG 4.1.3). Auto-dismiss pauses while a
 * hovering pointer or focus is inside a toast (WCAG 2.2.1). A touch does not
 * pause it.
 *
 * When a toast that has focus closes, focus goes to the next toast, else to the
 * previous toast. This applies to each route that closes a toast: the close
 * button, an action that calls `dismiss(id)`, and an eviction by `max`. When it
 * was the last toast, focus goes back to the element that had focus before focus
 * went into the stack (WCAG 2.4.3). After a press of a pointer, focus goes
 * directly back to that element. Focus in the next toast would pause auto-dismiss
 * after the pointer leaves. When focus went into the stack from the
 * body, as with F8, focus does not go to an element. A close while focus is not
 * in the toast does not move focus.
 *
 * A `toast()` call that replaces a toast can remove its focused control, as when
 * an action replaces its own toast. Focus then goes to the close button of that
 * toast. With no close button, it goes to the first control. The other rules are
 * the rules of a close. Thus after a press of a pointer, focus leaves the stack,
 * and the countdowns continue. A replacement while the window has no focus does
 * not move focus.
 *
 * While a toast shows, the viewport is a `section` with the name
 * "Notifications", so it is a `region` landmark, and a screen reader gets to
 * the stack from its landmark list. An empty viewport has no name and is not a
 * landmark. While a toast shows, F8 moves focus to the first control of the
 * newest toast that has one, and that focus pauses auto-dismiss. A keyboard user thus gets to an action such
 * as Undo before the toast times out (WCAG 2.1.1). F8 with a modifier key, and
 * an F8 that a different handler cancels first, do not move focus. A modal
 * overlay does not hide the viewport from a screen reader, so a toast that
 * comes while a `Dialog` is open is spoken.
 *
 * Renders nothing on the server and during hydration; the portal mounts in an
 * effect afterwards, keeping the first client render identical to the SSR
 * output.
 *
 * By default the stack is on the full bottom edge below the `sm` breakpoint,
 * and in the bottom right corner from it. The order, the motion, and the gap of
 * the stack follow the edge of the position in force at the viewport.
 */
export function Toast({ position = TOAST_POSITION }: ToastProps) {
	const { toasts, dismiss, pause, resume, reset, show, marked } = useToastViewport()

	const portalContainer = usePortalContainer()

	// A map with no `initial` value takes the bottom edge there, in the CSS and in the order alike.
	const stackPosition = withInitial(position, 'bottom')

	const stack = k({ position: stackPosition })

	// The stack portals out of the place that renders it, so its breakpoints
	// read the box that holds the portal, as its CSS does. The host gives the
	// same frame to the toasts.
	const frame = findBreakpointFrame(useMountedBreakpointFrame(), portalContainer)

	// The order, the motion, and the gap of the stack follow the edge that the
	// stack is on at the viewport.
	const isTop = useResponsiveValueIn(frame, stackPosition, 'bottom').startsWith('top')

	// Gate on post-mount state rather than `typeof document`: an SSR/client
	// branch makes the first client render diverge from the server HTML and
	// trips React's hydration mismatch.
	const hydrated = useHydrated()

	const viewportRef = useRef<HTMLElement>(null)

	// The element that held focus before focus entered the stack. When the last
	// toast closes, or a pointer closes a toast, focus goes back to it.
	const returnFocusRef = useRef<HTMLElement | null>(null)

	const hasToasts = toasts.length > 0

	const intl = useIntl()

	// F8 moves focus into the stack, as in Radix. The stack is at the end of the
	// body, so Tab gets to it only after the full page.
	useEffect(() => {
		if (!hasToasts) return

		return subscribeDocumentEvent('keydown', (event) => {
			if (!isPlainF8(event)) return

			const target = firstControlOfNewest(viewportRef.current)

			if (!target) return

			event.preventDefault()

			focusFromInput(target)
		})
	}, [hasToasts])

	if (!hydrated) return null

	// The host writes the density and the direction of the scope, as for each
	// portal. A `start` or `end` position and the text of each toast then
	// follow that direction.
	return createPortal(
		<PortalHost frame={frame}>
			{/* `layout`: each toast FLIPs into the slot of a toast that leaves. */}
			<MotionRoot layout>
				{/* A named `section` is a `region` landmark. The viewport is not a live
				    region: each toast carries its own `role` (status / alert) mapping
				    severity to politeness directly. */}
				<section
					ref={viewportRef}
					data-slot="toast-viewport"
					// A modal overlay keeps a live layer in the accessibility tree, so a
					// toast that comes while a Dialog is open is spoken (`utilities/live-layer.ts`).
					data-live-layer=""
					// Named only while it holds a toast: an empty stack is no landmark, and
					// two empty stacks on one page do not give two of the same name.
					aria-label={hasToasts ? intl.formatMessage(messages.notifications) : undefined}
					className={stack.base}
					// The `relatedTarget` of a focus that comes from outside the viewport is
					// the element to return to. A focus from the body, as from F8, has no
					// `relatedTarget` and clears the target, so a close never goes to an
					// element that did not have focus. A focus in a portal of a toast, as in
					// a menu of its actions, comes up the React tree but is not in the
					// viewport, so it records nothing.
					onFocus={(event) => {
						const viewport = event.currentTarget

						const from = event.relatedTarget

						if (!viewport.contains(event.target) || viewport.contains(from)) return

						returnFocusRef.current = from instanceof HTMLElement ? from : null
					}}
				>
					{/* A list, so AT gives the count of the toasts and the position of each. */}
					<ol className={stack.scroll}>
						<AnimatePresence>
							{toasts.map((toast, index) => (
								<ToastAlert
									key={toast.item}
									toast={toast}
									edge={isTop ? 'top' : 'bottom'}
									zIndex={toasts.length - index}
									closable={toast.closable}
									onOpenChange={(open, id) => {
										// The only dismissal a reader drives directly, so it names itself.
										if (!open) dismiss(id, 'close')
									}}
									onLeave={(item, held) => moveFocus(item, held, returnFocusRef.current)}
									onShow={show}
									onMarked={marked}
									onPause={pause}
									onResume={resume}
									onReset={reset}
								/>
							))}
						</AnimatePresence>
					</ol>
				</section>
			</MotionRoot>
		</PortalHost>,
		portalContainer ?? document.body,
	)
}

/**
 * Whether the last input is a press of a pointer. A click from a screen reader
 * in the toast can come after an earlier press out of the toast, and it is not a
 * press. After a press in the toast, a click with no pointer is a script click
 * of its action, such as a download, and is part of that press. The click can be
 * on `held`, a control that is no longer in `item`.
 * @internal
 */
function endedByPress(item: Element, held: Element) {
	const { event } = lastInputEvent()

	const virtual =
		!lastPressWithin(item) &&
		event instanceof MouseEvent &&
		isVirtualClick(event) &&
		event.target instanceof Node &&
		(item.contains(event.target) || held.contains(event.target))

	return lastInputIsPointer() && !virtual
}

/**
 * Moves focus from `held`, a control of the toast `item`. The toast closes, and
 * its item is about to go `inert`, or the control left a toast that stays. Focus
 * then falls to the body (WCAG 2.4.3). Focus goes to the toast itself when it
 * stays and has a control. If not, it goes to the nearest next toast in the list
 * that has a control, else to the nearest previous one, else to `returnTo`.
 *
 * After a press of a pointer, focus goes to `returnTo` and to no toast. The press
 * on a button puts focus in its toast, except in WebKit. Focus in the stack
 * would then hold every countdown after the pointer leaves. The page does not
 * scroll, because the reader can have scrolled away from `returnTo`.
 * @internal
 */
function moveFocus(item: Element, held: Element, returnTo: HTMLElement | null) {
	const origin = returnTo?.isConnected ? returnTo : null

	if (endedByPress(item, held)) {
		focusFromInput(origin, { preventScroll: true })

		return
	}

	const items = Array.from(item.parentElement?.children ?? [])

	const index = items.indexOf(item)

	// The toast itself, the next toasts, then the previous ones, nearest first. An
	// item is `inert` in its exit, and `data-leaving` from the commit before it, so
	// toasts that close together never give the focus to each other. A toast with
	// no control is skipped.
	const nearest = [item, ...items.slice(index + 1), ...items.slice(0, index).reverse()].filter(
		(candidate) => !candidate.matches('[inert], [data-leaving]'),
	)

	const target =
		nearest
			.map(
				(candidate) =>
					candidate.querySelector<HTMLElement>('[data-slot="alert-close"]') ??
					getTabbableElements(candidate)[0],
			)
			.find(Boolean) ?? origin

	focusFromInput(target)
}
