'use client'

import { useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { useTimeout } from '../../hooks/use-timeout'
import { subscribeDocumentEvent } from '../../utilities/document-listener'
import type { ToastData } from './types'

/**
 * Owns the auto-dismiss countdowns for {@link ToastProvider}. Each toast counts down its own
 * `duration`. One timer is armed to the earliest live deadline, and it pauses while pointer or
 * focus holds exist (WCAG 2.2.1). It also pauses while the document is hidden, so that no toast
 * goes away before the reader comes back to the page.
 *
 * @param toasts - Reads the toast list of the provider.
 * @param start - Called with the ids whose time is up, oldest first. The staggered queue
 * removes them one at a time.
 * @param stop - Called on the first hold, so that the staggered queue empties too.
 * @returns The timer controls: `arm`, `pause`, and `resume`.
 *
 * @remarks
 * The pause is a source count, not a flag. Each hold (a toast's hover, a
 * toast's focus, the hidden document) pairs one `pause()` with one `resume()`, and the timer runs
 * only at zero. A boolean can't survive a toast unmounting mid-hold. The
 * releasing `pointerleave`/`blur` never fires for a removed node, and a single
 * flag can't tell which holds remain. Each `ToastAlert` therefore releases its
 * own holds on unmount, and the count settles back to running.
 *
 * One pause covers the whole stack. A hold on any toast stops every countdown.
 * @internal
 */
export function useToastTimer(
	toasts: () => ToastData[],
	start: (ids: string[]) => void,
	stop: () => void,
) {
	// The time left for each counted toast, measured at `sinceRef`.
	const remainingRef = useRef(new Map<string, number>())

	const timer = useTimeout()

	const sinceRef = useRef(0)

	const pauseCountRef = useRef(0)

	// When the whole provider unmounts, the cleanup of this timer runs before the
	// cleanup of each `ToastAlert`, and a held toast calls `resume` from its
	// cleanup. The `set` of that `resume` waits for an effect that never runs
	// again (`useTimeout`), so no countdown outlives the provider.

	// Moves each countdown to now, and drops the toasts that are gone or leave by
	// another route. While held, the clock is stopped, so no time is subtracted.
	const settle = useCallback(() => {
		const now = Date.now()

		const elapsed = pauseCountRef.current > 0 ? 0 : now - sinceRef.current

		sinceRef.current = now

		const live = new Set(
			toasts()
				.filter((toast) => !toast.dismissed)
				.map((toast) => toast.id),
		)

		for (const [id, left] of remainingRef.current) {
			if (live.has(id)) remainingRef.current.set(id, Math.max(left - elapsed, 0))
			else remainingRef.current.delete(id)
		}
	}, [toasts])

	// Arms the one timer to the earliest live deadline. Call it after `settle`.
	const schedule = useCallback(() => {
		// The timer arms again from its own callback. It calls `run`, not `schedule`:
		// the React Compiler does not compile a `useCallback` that reads its own
		// binding.
		const run = () => {
			timer.clear()

			// WCAG 2.2.1: no live auto-dismiss timer under the user's pointer or focus.
			// The final `resume` arms again.
			if (pauseCountRef.current > 0 || remainingRef.current.size === 0) return

			// `useTimeout` caps a longer delay, so a longer countdown arms again at
			// each limit.
			const next = Math.min(...remainingRef.current.values())

			timer.set(() => {
				settle()

				const expired = toasts()
					.map((toast) => toast.id)
					.filter((id) => remainingRef.current.get(id) === 0)

				for (const id of expired) remainingRef.current.delete(id)

				if (expired.length > 0) start(expired)

				run()
			}, next)
		}

		run()
	}, [settle, start, timer, toasts])

	// Sets the countdown of one toast to `ms` from now, for a new toast or a reset.
	// While held, the countdown stays frozen until the final `resume`.
	const arm = useCallback(
		(id: string, ms: number) => {
			settle()

			remainingRef.current.set(id, ms)

			schedule()
		},
		[settle, schedule],
	)

	const pause = useCallback(() => {
		// Only the first hold freezes the countdowns; further holds just deepen it.
		if (pauseCountRef.current > 0) {
			pauseCountRef.current += 1

			return
		}

		settle()

		pauseCountRef.current = 1

		// `stop` empties the staggered queue. A live toast with no countdown is in
		// that queue, with its time up, so it counts again from zero.
		for (const toast of toasts()) {
			if (!(toast.dismissed || remainingRef.current.has(toast.id))) {
				remainingRef.current.set(toast.id, 0)
			}
		}

		timer.clear()
		stop()
	}, [settle, stop, timer, toasts])

	const resume = useCallback(() => {
		// Before the count drops, so that the held time is not subtracted.
		settle()

		// Floored: an unpaired release must not push the count negative and
		// swallow a later hold.
		pauseCountRef.current = Math.max(pauseCountRef.current - 1, 0)

		if (pauseCountRef.current > 0) return

		schedule()
	}, [settle, schedule])

	// The hidden document is one more hold. The sync is an effect event, so that a
	// new `pause` or `resume` does not subscribe again.
	const hiddenHeldRef = useRef(false)

	const syncHidden = useEffectEvent(() => {
		if (document.hidden === hiddenHeldRef.current) return

		hiddenHeldRef.current = document.hidden

		if (document.hidden) pause()
		else resume()
	})

	useEffect(() => {
		// The document can be hidden before the provider mounts.
		syncHidden()

		// The hold stays through a cleanup. A re-run (Strict Mode, <Activity>) syncs
		// it with the document again.
		return subscribeDocumentEvent('visibilitychange', () => syncHidden())
	}, [])

	return { arm, pause, resume }
}
