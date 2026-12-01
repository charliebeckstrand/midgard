'use client'

import { AnimatePresence } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useHydrated } from '../../hooks/use-hydrated'
import { useIsRtl } from '../../hooks/use-is-rtl'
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
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { adaptive, mapResponsive, type Responsive, withInitial } from '../../utilities/responsive'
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
 * button, an action that calls `dismiss(id)`, and an eviction by `maxToasts`. When it was the last toast, focus goes back to the element
 * that had focus before focus went into the stack (WCAG 2.4.3). When focus went
 * into the stack from the body, as with F8, focus does not go to an element. A
 * close while focus is not in the toast does not move focus.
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

	// The recipe holds physical positions only, so a `start` or `end` corner
	// resolves against the direction of the scope first.
	const rtl = useIsRtl()

	// A map with no `initial` value takes the bottom edge there, in the CSS and in the order alike.
	const physical = withInitial(
		mapResponsive(position, (value) => physicalPosition(value, rtl)),
		'bottom',
	)

	const stack = k({ position: physical })

	// The stack portals out of the place that renders it, so its breakpoints
	// read the box that holds the portal, as its CSS does. The host gives the
	// same frame to the toasts.
	const frame = findBreakpointFrame(useMountedBreakpointFrame(), portalContainer)

	// The order, the motion, and the gap of the stack follow the edge that the
	// stack is on at the viewport.
	const isTop = useResponsiveValueIn(frame, physical, 'bottom').startsWith('top')

	// Gate on post-mount state rather than `typeof document`: an SSR/client
	// branch makes the first client render diverge from the server HTML and
	// trips React's hydration mismatch.
	const hydrated = useHydrated()

	const viewportRef = useRef<HTMLElement>(null)

	// The element that held focus before focus entered the stack. When the last
	// toast closes, focus goes back to it.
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
									key={toast.id}
									toast={toast}
									edge={isTop ? 'top' : 'bottom'}
									zIndex={toasts.length - index}
									closable={toast.closable}
									onOpenChange={(open, id) => {
										// The only dismissal a reader drives directly, so it names itself.
										if (!open) dismiss(id, 'close')
									}}
									onLeave={() => returnFocus(returnFocusRef.current)}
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
 * Moves focus out of the toast that closes, before its item goes `inert` and
 * focus falls to the body (WCAG 2.4.3). Focus goes to the nearest next toast
 * in the list that has a control, else to the nearest previous one, else to
 * `returnTo`. When focus is not in a toast, as on a close by pointer, nothing
 * moves.
 * @internal
 */
function returnFocus(returnTo: HTMLElement | null) {
	const active = document.activeElement

	const item = active?.closest('[data-slot="toast-viewport"] li')

	if (!item) return

	// The items in list order, less the ones that already leave.
	const items = Array.from(item.parentElement?.children ?? []).filter(
		(sibling) => sibling === item || !sibling.hasAttribute('inert'),
	)

	const index = items.indexOf(item)

	// The next toasts, then the previous ones, nearest first. A toast with no
	// control is skipped.
	const neighbors = [...items.slice(index + 1), ...items.slice(0, index).reverse()]

	const target =
		neighbors
			.map(
				(neighbor) =>
					neighbor.querySelector<HTMLElement>('[data-slot="alert-close"]') ??
					getTabbableElements(neighbor)[0],
			)
			.find(Boolean) ?? (returnTo?.isConnected ? returnTo : null)

	focusFromInput(target)
}

/** A physical {@link ToastPosition}: the recipe's key for each position. @internal */
type PhysicalPosition = Exclude<ToastPosition, `${string}-${'start' | 'end'}`>

/** The physical position of `position`: `start` and `end` resolve against `rtl`. @internal */
function physicalPosition(position: ToastPosition, rtl: boolean): PhysicalPosition {
	switch (position) {
		case 'top-start':
			return rtl ? 'top-right' : 'top-left'
		case 'top-end':
			return rtl ? 'top-left' : 'top-right'
		case 'bottom-start':
			return rtl ? 'bottom-right' : 'bottom-left'
		case 'bottom-end':
			return rtl ? 'bottom-left' : 'bottom-right'
		default:
			return position
	}
}
