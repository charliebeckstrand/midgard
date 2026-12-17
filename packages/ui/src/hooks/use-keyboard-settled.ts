'use client'

import { useCallback, useMemo } from 'react'
import { lastInput } from '../utilities/last-input'
import type { AnimationFrame } from './use-animation-frame'
import { useAnimationFrame } from './use-animation-frame'

/**
 * Polls the visual viewport until its height stabilizes after the keyboard
 * starts moving (5 stable frames, ~83 ms at 60 fps), bailing after ~1s. Fires
 * the callback once settled.
 *
 * @internal
 */
function startSettlePoll(
	viewport: VisualViewport,
	frame: AnimationFrame,
	callback: () => void,
): void {
	const initialHeight = viewport.height

	let prevHeight = initialHeight

	let heightChanged = false

	let stableFrames = 0

	let totalFrames = 0

	const check = () => {
		totalFrames++

		const height = viewport.height

		if (!heightChanged && height !== initialHeight) heightChanged = true

		if (height === prevHeight) {
			// Only count stable frames after the keyboard has started moving.
			if (heightChanged) stableFrames++
		} else {
			stableFrames = 0

			prevHeight = height
		}

		if ((heightChanged && stableFrames >= 5) || totalFrames >= 60) {
			callback()

			return
		}

		frame.set(check)
	}

	frame.set(check)
}

/** The scheduler that {@link useKeyboardSettled} gives. Each function keeps its identity. */
export type KeyboardSettled = {
	/**
	 * Runs `callback` once the viewport settles, or at once when no virtual
	 * keyboard is involved. It cancels a pending callback first, so only the
	 * latest callback runs.
	 */
	schedule: (callback: () => void) => void
	/**
	 * Cancels a pending callback. It does nothing when no callback is pending. A
	 * caller cancels a callback that a later event makes wrong, such as an open
	 * that waits for the keyboard after a close.
	 */
	cancel: () => void
	/** Whether a callback waits for the keyboard. */
	pending: () => boolean
}

/**
 * Defers a callback until the virtual keyboard has settled. Fires
 * immediately on a device with no touch screen, after a mouse press or a key,
 * or when the keyboard is already visible. A mouse or a key on a device with a
 * touch screen brings up no keyboard, so it does not wait. A tap or a pen
 * can bring one up.
 *
 * @remarks Polls `visualViewport` height per frame, firing after ~5 stable
 * frames once it starts moving and bailing after ~1s. The pending frame is
 * canceled on unmount, on each new call (only the latest callback runs), and on
 * `cancel`.
 * @returns A stable {@link KeyboardSettled}.
 *
 * @internal
 */
export function useKeyboardSettled(): KeyboardSettled {
	const frame = useAnimationFrame()

	const schedule = useCallback(
		(callback: () => void) => {
			frame.clear()

			const viewport = window.visualViewport

			const input = lastInput()

			// No visual viewport API, no touch screen, a mouse press or a key, or the
			// keyboard is already visible: fire now.
			if (
				!viewport ||
				!('ontouchstart' in window) ||
				input === 'mouse' ||
				input === 'keyboard' ||
				viewport.height < window.innerHeight * 0.85
			) {
				callback()

				return
			}

			startSettlePoll(viewport, frame, callback)
		},
		[frame],
	)

	return useMemo(
		() => ({ schedule, cancel: frame.clear, pending: frame.pending }),
		[schedule, frame],
	)
}
