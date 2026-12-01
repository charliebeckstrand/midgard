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
	 * Starts the work that the content needs before a change applies. It gives
	 * `undefined` when the content is ready, and else a promise that settles when
	 * it is ready. The promise must not reject. It must keep its identity.
	 */
	ready?: (module: M) => Promise<unknown> | undefined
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
				.then((loaded) => Promise.all([prime?.(loaded, signal), ready?.(loaded)]))
				.catch(noop),
		[lazy, prime, ready],
	)

	useIdle(prepare)

	const fail = useFail()

	// The last change that waits. A later change waits for it, so the changes
	// apply in their order.
	const queue = useRef<Promise<void> | null>(null)

	const change = (update: (prev: T) => T) => {
		if (module !== null && queue.current === null && ready?.(module) === undefined) {
			setOpen(update)

			return
		}

		const step = (queue.current ?? Promise.resolve())
			.then(() => lazy.load())
			.then((loaded) => ready?.(loaded))
			.then(() => setOpen(update), fail)

		queue.current = step

		step.then(() => {
			if (queue.current === step) queue.current = null
		})
	}

	const warm = () => {
		lazy
			.load()
			.then((loaded) => ready?.(loaded))
			.catch(noop)
	}

	return { module, open, change, warm }
}
