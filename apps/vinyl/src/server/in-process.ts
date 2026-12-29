/** Where the values are, on the global object of the process. */
const STORE = Symbol.for('vinyl.process')

/**
 * Gives the one value of `name` in the process. `make` makes it at the first call.
 *
 * @remarks Next builds the pages and the route handlers as two copies of a
 * module, and each copy has its own variables. A value that both need, such as a
 * list that a page reads and a route handler drops, must thus be outside the
 * module.
 */
export function inProcess<T>(name: string, make: () => T): T {
	const store: Record<string, unknown> = Reflect.get(globalThis, STORE) ?? {}

	Reflect.set(globalThis, STORE, store)

	store[name] ??= make()

	return store[name] as T
}
