import { useCallback, useRef, useState } from 'react'
import { useFail } from '../../hooks/use-fail.ts'
import { useLazyModule } from '../../hooks/use-lazy-module.ts'
import type { LazyModule } from '../../utilities/lazy-module.ts'
import { noop } from '../../utilities/noop.ts'
import { useIdle } from './use-idle.ts'

/**
 * Holds the open state of a panel whose content is in a chunk of its own, such
 * as "Show code" or an entry of the API reference, and gives the chunk when it
 * is loaded.
 *
 * The chunk loads in idle time after the mount, or when the reader points at
 * the panel (`warm`). Each of these also starts the work of `ready`. A load in
 * the background that fails does nothing. The idle load is the one of the kit
 * ({@link useIdle}), so a browser with no `requestIdleCallback`, such as
 * Safari, starts it at once.
 *
 * A change applies when the chunk is loaded, so the panel opens at its full
 * height with its content in it. A panel that suspends opens empty, and React
 * then holds the content back for at least 300 ms. When the load fails, the
 * error boundary shows the failure, and offers a reload. A load that fails in a
 * tab that stayed open across a deploy does not succeed again in that page,
 * because the deploy removes the old chunk and the browser keeps the failure of
 * a module for the life of the document. Only a reload gets the new chunks.
 *
 * With `ready`, a change also waits for the work that the content needs before
 * it paints in full, such as the highlight of the code of "Show code". The
 * idle load starts that work too, so a change after it does not wait.
 *
 * A change is a function of the current state. Two changes before the load
 * each apply to the state that the one before them made, in their order.
 *
 * @fallback requestidlecallback until floor
 */
export function useLoadThenOpen<T, M>({
	initial,
	lazy,
	prime,
	ready,
}: {
	initial: T
	/** The chunk. Each mount of the same chunk shares one load. It must keep its identity. */
	lazy: LazyModule<M>
	/** More work in idle time after the load. It must keep its identity. */
	prime?: (module: M, signal: AbortSignal) => unknown
	/**
	 * Starts the work that the content needs before a change applies. `next` is
	 * the state that the change makes, or `undefined` when the hook starts the
	 * work before a change (the idle load and `warm`). It gives `undefined`
	 * when the state needs no work, such as a close, or the content is ready.
	 * Else it gives a promise that settles when the content is ready. The
	 * promise must not reject. It must keep its identity.
	 */
	ready?: (module: M, next: T | undefined) => Promise<unknown> | undefined
}): {
	/** The chunk, or `null` until it is loaded. */
	module: M | null
	open: T
	change: (update: (prev: T) => T) => void
	warm: () => void
} {
	const [open, setOpen] = useState(initial)

	const module = useLazyModule(lazy, false)

	const prepare = useCallback(
		(signal: AbortSignal) =>
			lazy
				.load()
				.then((loaded) => Promise.all([prime?.(loaded, signal), ready?.(loaded, undefined)]))
				.catch(noop),
		[lazy, prime, ready],
	)

	useIdle(prepare)

	const fail = useFail()

	// The state after the last change that applied. A change computes its next
	// state from it, so `ready` sees the state that the change makes.
	const state = useRef(initial)

	const apply = (next: T) => {
		state.current = next

		setOpen(next)
	}

	// The last change that waits. A later change waits for it, so the changes
	// apply in their order.
	const queue = useRef<Promise<void> | null>(null)

	const change = (update: (prev: T) => T) => {
		if (module !== null && queue.current === null) {
			const next = update(state.current)

			const wait = ready?.(module, next)

			if (wait === undefined) {
				apply(next)

				return
			}
		}

		const step = (queue.current ?? Promise.resolve())
			.then(() => lazy.load())
			.then(async (loaded) => {
				// Each change before this one applied, and no change applies while
				// this one waits, so the state is current.
				const next = update(state.current)

				await ready?.(loaded, next)

				apply(next)
			})
			.catch(fail)

		queue.current = step

		step.then(() => {
			if (queue.current === step) queue.current = null
		})
	}

	const warm = () => {
		lazy
			.load()
			.then((loaded) => ready?.(loaded, undefined))
			.catch(noop)
	}

	return { module, open, change, warm }
}
