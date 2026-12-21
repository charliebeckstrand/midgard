'use client'

import { useCallback, useRef } from 'react'
import type { ValueStore } from '../../utilities/emitter'
import type { ToastData } from './types'

/**
 * Drives the staggered exit queue for {@link ToastProvider}. `start` adds the toasts whose
 * time is up, and the queue removes them one at a time, so that their leave animations
 * do not overlap. After it removes a toast that a viewport shows, the queue waits for the
 * exit of that toast: `exited` with its id. A toast that no viewport shows has no exit,
 * so the queue goes on at once.
 *
 * @param store - The toast list of the provider.
 * @param shown - Whether a viewport shows the toast with the id.
 * @param onRemove - Called with each toast the queue takes out of the list, after the
 * removal. The queue does not name the reason; the provider does.
 * @returns The queue controls: `start`, `stop`, `unqueue`, and `exited`.
 * @internal
 */
export function useToastQueue(
	store: ValueStore<ToastData[]>,
	shown: (id: string) => boolean,
	onRemove: (toast: ToastData) => void,
) {
	const queueRef = useRef<string[]>([])

	// The id of the toast whose exit the queue waits for, else `null`.
	const waitingRef = useRef<string | null>(null)

	// Empties the queue. An exit that runs still ends before the next removal,
	// so the queue keeps its wait for that exit.
	const stop = useCallback(() => {
		queueRef.current = []
	}, [])

	// Removes queued toasts from the head until it removes one that a viewport
	// shows, and then waits for its exit. Skips an id that left by another route
	// after it was queued, and a toast that `dismiss` marked, which leaves when its
	// mark commits.
	const advance = useCallback(() => {
		waitingRef.current = null

		while (queueRef.current.length > 0) {
			const id = queueRef.current.shift() as string

			const removed = store.get().find((toast) => toast.id === id && !toast.dismissed)

			if (!removed) continue

			if (shown(id)) waitingRef.current = id

			store.set(store.get().filter((toast) => toast !== removed))

			onRemove(removed)

			if (waitingRef.current !== null) return
		}
	}, [store, shown, onRemove])

	// Adds `ids` behind the ids already queued. A queue that waits for an exit
	// takes them after that exit; an idle queue starts at once.
	const start = useCallback(
		(ids: string[]) => {
			for (const id of ids) {
				if (!queueRef.current.includes(id)) queueRef.current.push(id)
			}

			if (waitingRef.current === null) advance()
		},
		[advance],
	)

	// The toast `id` left each viewport. When the queue waits for its exit, the
	// queue goes on.
	const exited = useCallback(
		(id: string) => {
			if (waitingRef.current === id) advance()
		},
		[advance],
	)

	// Takes `id` out of the queue, because its time is no longer up. A new call
	// replaced the toast, or a click started its countdown again. A new toast can
	// take the id of a toast that leaves, and the id then stays shown past that
	// exit. Thus the queue does not wait for the exit, and goes on.
	const unqueue = useCallback(
		(id: string) => {
			queueRef.current = queueRef.current.filter((queued) => queued !== id)

			exited(id)
		},
		[exited],
	)

	return { start, stop, unqueue, exited }
}
