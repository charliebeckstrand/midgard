import { noopSubscribe } from './noop.ts'

/** A set of listeners with no payload, and the call that notifies them. @internal */
export type Emitter = {
	/** Adds `listener`, and returns the call that removes it. */
	subscribe: (listener: () => void) => () => void
	/** Calls each listener once. */
	emit: () => void
}

/**
 * A new, empty {@link Emitter}.
 *
 * @remarks `emit` calls a copy of the listener set. A listener that subscribes
 * or unsubscribes during the call changes the next `emit`, not this one.
 */
export function createEmitter(): Emitter {
	const listeners = new Set<() => void>()

	return {
		subscribe: (listener) => {
			listeners.add(listener)

			return () => {
				listeners.delete(listener)
			}
		},
		emit: () => {
			for (const listener of [...listeners]) listener()
		},
	}
}

/** One value that listeners can follow. @internal */
export type ValueStore<T> = {
	/** The current value. */
	get: () => T
	/** Writes `next`, and calls each listener when `next` differs from the current value. */
	set: (next: T) => void
	/** Adds `listener`, and returns the call that removes it. */
	subscribe: (listener: () => void) => () => void
}

/**
 * The read side of a {@link ValueStore}. A context carries such a store, not
 * the value, so a new value renders only the readers of the store, and not
 * each consumer of the context. @internal
 */
export type ReadableStore<T> = Pick<ValueStore<T>, 'get' | 'subscribe'>

/**
 * A {@link ReadableStore} that always holds `value`.
 *
 * @internal
 */
export function createFixedStore<T>(value: T): ReadableStore<T> {
	return { get: () => value, subscribe: noopSubscribe }
}

/**
 * A new {@link ValueStore} that holds `initial`.
 *
 * @param same - Whether two values are equal. A write of a value equal to the
 * current one keeps the current one and calls no listener.
 * @internal
 */
export function createValueStore<T>(
	initial: T,
	same: (a: T, b: T) => boolean = Object.is,
): ValueStore<T> {
	let value = initial

	const { subscribe, emit } = createEmitter()

	return {
		get: () => value,
		set: (next) => {
			if (same(value, next)) return

			value = next

			emit()
		},
		subscribe,
	}
}
