'use client'

import type { ValueAnimationTransition } from 'motion'
import { animate } from 'motion'
import { useEffect, useEffectEvent, useRef } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useTimeout } from '../../hooks/use-timeout'
import { k } from '../../recipes/kata/hold-button'

/**
 * Options for {@link useHoldButtonGesture}.
 * @internal
 */
export type HoldGestureOptions = {
	duration: number
	disabled: boolean | undefined
	/**
	 * Whether the confirm step is armed. The fill then stays full until it ends.
	 * @defaultValue false
	 */
	armed?: boolean
	onHoldComplete?: () => void
	onHoldStart?: () => void
	onHoldCancel?: () => void
}

/**
 * Press-and-hold gesture engine behind {@link HoldButton}: runs the completion
 * timer, drives the fill animation through Motion, and guards against focus loss.
 * While the confirm step is armed, the fill stays full, so a sighted reader sees
 * that the next activation completes the action.
 *
 * @returns `{ fillRef, start, cancel }`: `fillRef` attaches to the fill overlay
 * span the hook scales directly; `start` begins a hold; `cancel` aborts one in
 * progress, and returns `true` when a hold was in progress. Both are idempotent
 * against the current holding state.
 * @remarks
 * The fill animates unconditionally (WCAG 2.3.3 essential exception, gating an
 * irreversible action); only the decorative snap-back reset and the move to the
 * armed fill collapse to instant under prefers-reduced-motion. A hold that starts
 * while the fill is armed grows from 0, not from the full fill. Window-blur and visibility-change listeners
 * cancel a keyboard hold when focus leaves, since the keyup would otherwise route
 * elsewhere. Toggling `disabled` mid-hold cancels. Timers and listeners are torn
 * down when the effects clean up: at unmount, or when an `<Activity>` hides the
 * component. The hold then goes back to rest with no callback, so a component
 * that shows again starts a hold on the next press.
 * @internal
 */
export function useHoldButtonGesture({
	duration,
	disabled,
	armed = false,
	onHoldComplete,
	onHoldStart,
	onHoldCancel,
}: HoldGestureOptions) {
	const fillRef = useRef<HTMLSpanElement>(null)

	const holdingRef = useRef(false)

	// True while the fill shows the armed confirm step.
	const armedFillRef = useRef(false)

	const timer = useTimeout()

	// The fill animates unconditionally: it gates an irreversible action in
	// real time (WCAG 2.3.3 essential exception). The snap-back reset is
	// decorative and collapses to an instant under prefers-reduced-motion.
	const readReducedMotion = usePrefersReducedMotionReader()

	const resetTransition = () => (readReducedMotion() ? k.motion.instant : k.motion.reset)

	// A new animation of the fill takes over from the one that runs, from the
	// scale that the fill paints now. Motion reads the first scale from the
	// computed transform of the fill, so the first hold starts from 0.
	const setFill = (target: number, transition: ValueAnimationTransition) => {
		const fill = fillRef.current

		if (!fill) return

		animate(fill, { scaleX: target }, transition)
	}

	// Window-level guards for a keyboard hold: Alt-Tab or tab-away routes the
	// keyup elsewhere, and the guards cancel the hold on focus loss. One
	// controller per hold aborts both together, so handler identity is free to
	// vary with the per-render `start`/`cancel` closures.
	const guardsRef = useRef<AbortController | null>(null)

	const attachGuards = () => {
		const controller = new AbortController()

		guardsRef.current = controller

		window.addEventListener('blur', () => cancelLatest(), { signal: controller.signal })

		document.addEventListener(
			'visibilitychange',
			() => {
				if (document.hidden) cancelLatest()
			},
			{ signal: controller.signal },
		)
	}

	const detachGuards = () => {
		guardsRef.current?.abort()

		guardsRef.current = null
	}

	const start = () => {
		if (disabled || holdingRef.current) return

		holdingRef.current = true

		// A pointer press ends the confirm step, and its hold starts at once. The
		// fill is full then, so the hold grows it from 0.
		const scaleX = armedFillRef.current ? [0, 1] : 1

		armedFillRef.current = false

		const fill = fillRef.current

		if (fill) animate(fill, { scaleX }, { ...k.motion.hold, duration: duration / 1000 })

		attachGuards()

		timer.set(() => {
			holdingRef.current = false

			detachGuards()

			setFill(0, resetTransition())

			onHoldComplete?.()
		}, duration)

		onHoldStart?.()
	}

	const cancel = () => {
		if (!holdingRef.current) return false

		holdingRef.current = false

		timer.clear()

		detachGuards()

		setFill(0, resetTransition())

		onHoldCancel?.()

		return true
	}

	// The fill follows the confirm step: full while it is armed, and back to 0
	// when it ends. A hold owns the fill while it runs, and its end resets it.
	const showArmed = useEffectEvent((next: boolean) => {
		if (armedFillRef.current === next) return

		armedFillRef.current = next

		if (!holdingRef.current) setFill(next ? 1 : 0, resetTransition())
	})

	useEffect(() => {
		showArmed(armed)
	}, [armed])

	// The cleanup clears the completion timer, so it ends the hold too. An
	// `<Activity>` that hides the component keeps the refs and the fill, and
	// without this the next press after the show starts no hold. The effect
	// reads the fill, because React can detach the ref before the cleanup runs.
	useEffect(() => {
		const fill = fillRef.current

		return () => {
			holdingRef.current = false

			// The fill goes to 0 below, so the armed fill shows again when an
			// `<Activity>` shows the component.
			armedFillRef.current = false

			guardsRef.current?.abort()

			guardsRef.current = null

			if (fill) animate(fill, { scaleX: 0 }, k.motion.instant)
		}
	}, [])

	// The latest `cancel` closure, as an effect event. The window guards above
	// name it before this declaration and call it at event time. The disabled
	// effect below reads it too, so neither re-binds per render.
	const cancelLatest = useEffectEvent(() => cancel())

	// Cancels any in-progress hold when `disabled` changes. The effect depends
	// only on `disabled`, not on `onHoldCancel`.
	useEffect(() => {
		if (disabled) cancelLatest()
	}, [disabled])

	return { fillRef, start, cancel }
}
