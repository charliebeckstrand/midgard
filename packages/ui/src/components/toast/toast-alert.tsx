'use client'

import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { dataAttr } from '../../core/data-attr'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusDropped } from '../../primitives/focus/focus-dropped'
import * as m from '../../primitives/motion/motion-elements'
import { createPanelTravel } from '../../primitives/panel/panel-travel'
import type { AlertVariants } from '../../recipes/kata/alert'
import { k } from '../../recipes/kata/toast'
import { spokenText } from '../../utilities/accessible-name'
import { Alert } from '../alert'
import { severityColors } from '../alert/alert-severity'
import type { ToastData, ToastSeverity } from './types'

/**
 * Fade-out for a user dismissal, and for each exit under reduced motion. The
 * toast keeps its size, and the layout spring of the neighbors closes the slot.
 * Under reduced motion, the neighbors close the slot in one step.
 * @internal
 */
const fadeOut = { opacity: 0, transition: k.dismiss }

/**
 * Collapse for an auto-dismissal from a top viewport edge: height and the gap
 * padding below close together. The item clips the card while it closes, so the
 * card does not show over the toast below it.
 * @internal
 */
const autoDismissTop = {
	height: 0,
	paddingBottom: 0,
	overflow: 'hidden',
	transition: k.dismiss,
}

/** Collapse for an auto-dismissal from a bottom viewport edge. @internal */
const autoDismissBottom = {
	height: 0,
	paddingTop: 0,
	overflow: 'hidden',
	transition: k.dismiss,
}

/** The stack re-pack: neighbors FLIP into the dismissed toast's slot on the kata's layout spring. @internal */
const layoutTransition = { layout: k.spring }

/**
 * The {@link Alert} color of each toast severity: the Alert palette, and
 * `neutral` in the color that an Alert without a severity takes.
 * @internal
 */
const toastColors = { ...severityColors, neutral: 'zinc' } satisfies Record<
	ToastSeverity,
	NonNullable<AlertVariants['color']>
>

/** Props for {@link ToastAlert}, wired by {@link Toast} from the queue. @internal */
type ToastAlertProps = {
	toast: ToastData
	/** The viewport edge that the stack is on, at the `position` in force at the viewport. */
	edge: 'top' | 'bottom'
	zIndex: number
	/** @defaultValue true */
	closable?: boolean
	onOpenChange: (open: boolean, id: string) => void
	onPause: () => void
	onResume: () => void
	onReset: (id: string) => void
	/**
	 * Called when focus must move from `held`, a control of this toast. The toast
	 * is marked to leave while focus is on `held`, or `held` left the toast with
	 * the focus. `item` is the list item of the toast.
	 */
	onLeave: (item: Element, held: Element) => void
	/** Counts this toast as shown, from the mount of the item to the end of its exit. */
	onShow: (id: string) => () => void
	/** Called when the item commits the `dismissed` mark, so that its exit can start. */
	onMarked: (id: string) => void
}

/**
 * Single animated toast: maps severity to an {@link Alert} color and a live
 * `role`, and slides in from the viewport edge. It drives the pause/resume/reset
 * lifecycle on pointer and focus.
 *
 * The slide is the slide of an overlay panel (`createPanelTravel`), so a toast
 * and a Drawer come in as one motion. The exit is not: an older toast leaves from
 * the middle of the stack, so it fades or collapses in its place.
 *
 * @remarks `warning`/`error` use `role="alert"` (assertive, announces on
 * insertion). Other severities use `role="status"` and are mirrored through the
 * persistent announcer on mount. A screen reader can miss a live region
 * inserted with its text (WCAG 4.1.3). Auto-dismiss pauses while a hovering
 * pointer (mouse or pen) or focus is inside the toast (WCAG 2.2.1). A touch does
 * not hold it. Hover and focus hold the shared timer
 * independently (source-counted), and unmount releases this toast's holds. A
 * node removed under a stationary pointer or held focus gets no
 * `pointerleave`/`blur`, and an unreleased hold would freeze auto-dismiss for
 * every later toast. Thus a replacement that removes the focused control
 * releases the hold of the focus too. The outer element is an `li` of the toast
 * list, and the live `role` stays on the inner element, because an `li` takes no
 * live role.
 * Not exported; rendered by {@link Toast}.
 * @internal
 */
export function ToastAlert({
	toast,
	edge,
	zIndex,
	closable = true,
	onOpenChange,
	onPause,
	onResume,
	onReset,
	onLeave,
	onShow,
	onMarked,
}: ToastAlertProps) {
	const positionTop = edge === 'top'

	const itemRef = useRef<HTMLLIElement>(null)

	const still = usePrefersReducedMotion()

	const readEdge = useStableEvent(() => edge)

	const readReducedMotion = useStableEvent(() => still)

	// The layout animation of the item can make it the `offsetParent` of the toast,
	// so the travel takes the box of the stack.
	const readBox = useStableEvent(
		() => itemRef.current?.closest('[data-slot="toast-viewport"]') ?? null,
	)

	// Under reduced motion, the toast fades in at its place (WCAG 2.3.3).
	const [travel] = useState(() =>
		createPanelTravel({ readEdge, readBox, readReducedMotion, motion: k.motion }),
	)

	// Warning/error interrupt (assertive); everything else queues politely.
	const assertive = toast.severity === 'warning' || toast.severity === 'error'

	const autoDismiss = positionTop ? autoDismissTop : autoDismissBottom

	// Screen readers do not reliably announce role="status" content mounted in
	// the same commit as the live region; mirror polite toasts through the
	// persistent announcer on mount (WCAG 4.1.3). role="alert" announces on
	// insertion.
	const contentRef = useRef<HTMLDivElement>(null)

	useLayoutEffect(
		() => (contentRef.current ? travel.open(contentRef.current, () => {}, false) : undefined),
		[travel],
	)

	useAnnounceOnAppear(contentRef, true, { onMount: true, enabled: !assertive })

	// A replacement keeps the node. The live region speaks a change of its text
	// by itself, but it does not reliably speak a change of its role or a repeat
	// of its text. Only those two go to the shared announcer, at the politeness
	// of the new severity, so a screen reader never speaks a replacement twice.
	const revision = toast.revision

	const spoken = useRef<{ revision?: number; text: string; assertive: boolean } | null>(null)

	useEffect(() => {
		const text = contentRef.current ? spokenText(contentRef.current) : ''

		const last = spoken.current

		spoken.current = { revision, text, assertive }

		if (!last || last.revision === revision || !text) return

		if (last.assertive !== assertive || last.text === text) announce(text, { assertive })
	}, [revision, assertive])

	// Hover and focus each hold the timer's source-counted pause at most once;
	// the flags keep every hold/release paired so the count balances.
	const hoverHeldRef = useRef(false)

	const focusHeldRef = useRef(false)

	// The control that has the focus while `focusHeldRef` holds.
	const focusedRef = useRef<Element | null>(null)

	// One hold/release pair per source; `held` is that source's flag.
	function hold(held: RefObject<boolean>) {
		if (held.current) return

		held.current = true

		onPause()
	}

	function release(held: RefObject<boolean>) {
		if (!held.current) return

		held.current = false

		onResume()
	}

	// An effect event: the unmount release must call the current resume without
	// the effect keying on it (a dep change would release still-live holds mid-life).
	const resume = useEffectEvent(() => onResume())

	function holdFocus(focused: Element) {
		focusedRef.current = focused

		hold(focusHeldRef)
	}

	const holdActive = useEffectEvent((active: Element) => holdFocus(active))

	// A toast removed while hovered or focused (close click, eviction by `max`,
	// programmatic dismiss) gets no pointerleave/blur, so release its holds here;
	// otherwise the stuck count freezes auto-dismiss for every later toast.
	useEffect(() => {
		// Focus can be in the toast before this effect runs: a close moves focus to
		// a toast that mounts in the same commit. A re-run after the cleanup below
		// (a re-show under <Activity>, or Strict Mode) gets no new `focus` event, so
		// the effect takes the hold again.
		const active = document.activeElement

		if (active && contentRef.current?.contains(active)) holdActive(active)

		return () => {
			if (hoverHeldRef.current) resume()

			if (focusHeldRef.current) resume()

			// Reset so a re-show under <Activity> (effect cleanup runs while the
			// refs persist) starts unheld: a stale flag would swallow the next
			// hold and let auto-dismiss run under the pointer.
			hoverHeldRef.current = false

			focusHeldRef.current = false
		}
	}, [])

	const leave = useEffectEvent((held: Element) => {
		if (itemRef.current) onLeave(itemRef.current, held)
	})

	const releaseFocus = useEffectEvent(() => release(focusHeldRef))

	const mark = useEffectEvent(() => onMarked(toast.id))

	const showItem = useEffectEvent(() => onShow(toast.id))

	// The item counts as shown from its mount. `AnimatePresence` unmounts it at
	// the end of its exit, and the queue of the provider waits for that.
	useLayoutEffect(() => showItem(), [])

	// A replacement can remove the focused control, as when an action replaces its
	// own toast. React sends no `onBlur` for it, so the hold ends here. The focus
	// fell to the body, so it moves too (WCAG 2.4.3). A focus that comes back into
	// this toast takes the hold again. The effect runs when this toast renders, so
	// an action that removes its own control with no `toast()` call does not run it.
	useLayoutEffect(() => {
		const focused = focusedRef.current

		if (!focusHeldRef.current || !focused || focused === document.activeElement) return

		releaseFocus()

		if (focusDropped()) leave(focused)
	})

	// Every route that closes a toast marks it `dismissed` first: the close button,
	// an action that calls `dismiss(id)`, and an eviction. The provider removes the
	// toast when the item committed the mark, so the exit is the exit of a
	// dismissal. The item goes `inert` only on its removal, so the focus moves out
	// here, before focus falls to the body (WCAG 2.4.3).
	useLayoutEffect(() => {
		if (!toast.dismissed) return

		const active = document.activeElement

		if (active && itemRef.current?.contains(active)) leave(active)

		mark()
	}, [toast.dismissed])

	return (
		<m.li
			ref={itemRef}
			layout
			data-leaving={dataAttr(toast.dismissed)}
			className={k({ edge }).item}
			style={{ zIndex }}
			// The collapse moves the neighbors in each frame, and Motion holds only its
			// `height` still under reduced motion, not its padding. Thus the toast
			// fades there (WCAG 2.3.3).
			exit={toast.dismissed || still ? fadeOut : autoDismiss}
			transition={layoutTransition}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: a surface around the toast that holds its countdown, not a control. */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: the click only starts the countdown again, and focus holds it for a keyboard user. */}
			<div
				ref={contentRef}
				role={assertive ? 'alert' : 'status'}
				// Pointer and focus pause auto-dismiss independently (WCAG 2.2.1):
				// with both holds counted, releasing one under the other (Tab out
				// while hovered, mouse out while focused) keeps the timer paused.
				// Only a hovering pointer holds. A tap gets no leave until a later tap
				// lands elsewhere, and its hold would stop every countdown.
				onPointerEnter={(event) => {
					if (event.pointerType !== 'touch') hold(hoverHeldRef)
				}}
				onPointerLeave={() => release(hoverHeldRef)}
				// `onFocus`/`onBlur` bubble (focusin/focusout); a move within the
				// subtree re-fires them. The held flag and the relatedTarget check
				// then keep the hold count, and only the recorded control changes.
				// Release only when focus leaves the toast.
				onFocus={(event) => holdFocus(event.target)}
				onBlur={(event) => {
					if (event.currentTarget.contains(event.relatedTarget as Node | null)) return

					release(focusHeldRef)
				}}
				onClick={() => onReset(toast.id)}
			>
				<Alert
					open={true}
					variant="solid"
					color={toastColors[toast.severity ?? 'info']}
					title={toast.title}
					description={toast.description}
					actions={toast.actions}
					closable={closable}
					onOpenChange={(open) => onOpenChange(open, toast.id)}
					className={k().card}
				/>
			</div>
		</m.li>
	)
}
