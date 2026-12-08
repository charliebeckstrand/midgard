'use client'

import type { ReactNode } from 'react'
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { hasContent } from '../../utilities/children'
import { createValueStore } from '../../utilities/emitter'
import { randomId } from '../../utilities/random-id'
import type { ToastContextValue, ToastViewportContextValue } from './context'
import { ToastContext, ToastViewportContext } from './context'
import type { ToastData, ToastDismissReason, ToastInput } from './types'
import { useToastQueue } from './use-toast-queue'
import { useToastTimer } from './use-toast-timer'

/** Props for {@link ToastProvider}: the default `duration` and `maxToasts` cap, plus `children`. */
export type ToastProviderProps = {
	children: ReactNode
	/**
	 * Default lifetime (ms) for toasts that set no `persist`, no `duration`, and no `actions`.
	 *
	 * @defaultValue 5000
	 */
	duration?: number
	/**
	 * Cap on active toasts; oldest are dismissed when exceeded.
	 *
	 * @defaultValue 5
	 */
	maxToasts?: number
}

/**
 * Toast state. Manages the toast queue, timers, and pause/resume
 * behavior, and exposes `useToast()` to any descendant. Render a `<Toast>`
 * viewport (from `ui/toast`) anywhere inside the provider to display the
 * queued toasts.
 *
 * `UIProvider` already mounts one, with its viewport, for the whole app. Use
 * this provider for a queue of its own, such as one with a different
 * `maxToasts` in one part of the page.
 *
 * @remarks
 * Each toast counts down its own `duration`, and leaves with `'timeout'` when its own time is
 * up. A new toast does not change the time left on the others. A hover or focus on any toast
 * pauses all the countdowns (WCAG 2.2.1).
 *
 * A `toast()` call with the `id` of a live toast replaces that toast in place, and its
 * countdown starts again. A repeated toast thus shows once, and a loading toast can turn
 * into its result.
 */
export function ToastProvider({ children, duration = 5000, maxToasts = 5 }: ToastProviderProps) {
	// The callbacks read and write the list in the store, because one call can
	// read its own write before the next render. Render reads the store through
	// `useSyncExternalStore`.
	const [store] = useState(() => createValueStore<ToastData[]>([]))

	const toasts = useSyncExternalStore(store.subscribe, store.get, store.get)

	// How many viewports show each toast. A viewport counts a toast from the
	// mount of its item to the end of its exit.
	const shownRef = useRef(new Map<string, number>())

	const shown = useCallback((id: string) => shownRef.current.has(id), [])

	/*
	 * `dismissed` is the latch. It is written once, in `dismiss` below, at the moment a
	 * toast starts leaving, and it rides the toast rather than a parallel register.
	 * The second `dismiss` of a departure, and the queue removing a toast that
	 * `dismiss` already marked, both find it set and stay quiet.
	 */
	const handleRemove = useCallback((toast: ToastData) => {
		// The queue is the timeout exit; the other three routes report from `dismiss`.
		if (!toast.dismissed) toast.onDismiss?.('timeout')
	}, [])

	const { start, stop, unqueue, exited } = useToastQueue(store, shown, handleRemove)

	const { arm, disarm, pause, resume } = useToastTimer(store.get, start, stop)

	// Removes the entry of `id` that leaves, so its exit starts. A viewport calls
	// it when it committed the mark (`marked`). A later call can give the id to a
	// new toast, and that toast stays.
	const remove = useCallback(
		(id: string) => {
			const next = store.get().filter((item) => !(item.id === id && item.dismissed))

			if (next.length === store.get().length) return

			store.set(next)

			if (next.length === 0) stop()
		},
		[store, stop],
	)

	const dismiss = useCallback(
		(id: string, reason: ToastDismissReason = 'dismissed') => {
			const toast = store.get().find((item) => item.id === id)

			if (!toast) return

			if (toast.dismissed) return remove(id)

			store.set(store.get().map((item) => (item.id === id ? { ...item, dismissed: true } : item)))

			// After the mark, so a consumer that dismisses from inside its own handler
			// re-finds a marked toast and takes the removal branch instead of reporting
			// a second time.
			toast.onDismiss?.(reason)

			// A viewport that shows the toast commits the mark first, so the toast
			// leaves with the exit of a dismissal (`marked`). With no such viewport,
			// the toast goes at once.
			if (!shown(id)) remove(id)
		},
		[store, shown, remove],
	)

	// A viewport shows the toast `id`, until the returned call. When the last
	// viewport stops, the toast has left the page: the queue goes on, and a
	// toast that leaves goes from the list.
	const show = useCallback(
		(id: string) => {
			const counts = shownRef.current

			counts.set(id, (counts.get(id) ?? 0) + 1)

			return () => {
				const left = (counts.get(id) ?? 1) - 1

				if (left > 0) {
					counts.set(id, left)

					return
				}

				counts.delete(id)

				remove(id)

				exited(id)
			}
		},
		[remove, exited],
	)

	const toast = useCallback(
		(data: ToastInput) => {
			const id = data.id ?? randomId()

			// A toast with actions is a time limit on input, so it stays until the
			// reader acts, unless the caller sets a time (WCAG 2.2.1). The test is the
			// test of the Alert, so a toast that shows no actions row gets a timer.
			const persist = data.persist ?? (hasContent(data.actions) && data.duration === undefined)

			const next: ToastData = { ...data, id, persist, duration: data.duration ?? duration }

			// The id leaves the exit queue, so the toast of this call does not leave in
			// the place of an earlier toast whose time was up under the same id.
			unqueue(id)

			const live = store.get().find((item) => item.id === id && !item.dismissed)

			if (live) {
				// A call with the id of a live toast replaces that toast in place, so the
				// toast keeps its place and its key. Its countdown starts again. The node
				// stays, so a screen reader does not speak the new text by itself. The
				// revision tells the toast to speak it.
				const replaced: ToastData = { ...next, revision: (live.revision ?? 0) + 1 }

				store.set(store.get().map((item) => (item.id === id ? replaced : item)))

				if (persist) disarm(id)
				else arm(id, next.duration)

				return id
			}

			// A toast that leaves under the same id has reported its exit. The new toast
			// takes its place at once, so two entries never share a key.
			store.set([...store.get().filter((item) => item.id !== id), next])

			if (maxToasts > 0) {
				const active = store.get().filter((item) => !item.dismissed)

				for (const evicted of active.slice(0, Math.max(0, active.length - maxToasts))) {
					dismiss(evicted.id, 'evicted')
				}
			}

			if (!persist) arm(id, next.duration)

			return id
		},
		[store, maxToasts, duration, arm, disarm, dismiss, unqueue],
	)

	const resetToast = useCallback(
		(id: string) => {
			const target = store.get().find((item) => item.id === id)

			if (!target || target.dismissed || target.persist) return

			arm(id, target.duration)
		},
		[store, arm],
	)

	// A closure of its own, with one parameter. A caller that passes `dismiss` by reference,
	// as in `ids.forEach(dismiss)`, cannot put a second argument into the reason.
	const publicValue = useMemo<ToastContextValue>(
		() => ({ toast, dismiss: (id: string) => dismiss(id) }),
		[toast, dismiss],
	)

	// The value changes only with the toasts. A new value at each render of the
	// provider changes the context above all of the app, and React must then
	// hydrate each Suspense boundary of the app before it can continue.
	const viewportValue = useMemo<ToastViewportContextValue>(
		() => ({
			toasts: toasts.toReversed(),
			dismiss,
			pause,
			resume,
			reset: resetToast,
			show,
			marked: remove,
		}),
		[toasts, dismiss, pause, resume, resetToast, show, remove],
	)

	return (
		<ToastContext value={publicValue}>
			<ToastViewportContext value={viewportValue}>{children}</ToastViewportContext>
		</ToastContext>
	)
}
