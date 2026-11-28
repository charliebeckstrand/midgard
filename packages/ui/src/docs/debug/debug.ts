import { noop } from '../../utilities/noop.ts'

// The debug tools of the docs. They are off by default, and `?debug` in the
// address turns them on for that load of the page. `tools.ts` loads only then,
// so a page with no flag loads no part of them.

/**
 * Whether the debug tools run on this load of the page: `?debug` or
 * `?debug=true` turns them on. The tools stay on until the next full load,
 * and a load with no flag has no tools.
 */
export function readDebugFlag(search: string): boolean {
	const flag = new URLSearchParams(search).get('debug')

	return flag === '' || flag === 'true'
}

/**
 * The target of a navigation in the docs, with `?debug` added while the
 * current address holds the flag. Thus a link keeps the flag, and a reload of
 * the next page starts the tools again. A hash alone keeps the search of the
 * address, so it stays on this page with the flag. A target that has the flag
 * stays as it is.
 *
 * @param to - A path of the docs, such as `/tabs#controlled`, or a relative path.
 * @param search - The search of the current address.
 */
export function keepDebug(to: string, search: string): string {
	if (!readDebugFlag(search)) return to

	if (to.startsWith('#')) return `${search}${to}`

	const hashAt = to.indexOf('#')

	const path = hashAt === -1 ? to : to.slice(0, hashAt)

	const hash = hashAt === -1 ? '' : to.slice(hashAt)

	const queryAt = path.indexOf('?')

	if (queryAt !== -1 && new URLSearchParams(path.slice(queryAt)).has('debug')) return to

	// The flag keeps its form, `debug` or `debug=true`, so a link to the current
	// page gives the address of the page.
	const value = new URLSearchParams(search).get('debug')

	return `${path}${queryAt === -1 ? '?' : '&'}debug${value ? `=${value}` : ''}${hash}`
}

let running = false

/** Whether the debug tools run on this load of the page. The server renders with no tools. */
export function isDebugging(): boolean {
	return running
}

/** Marks the debug tools as running or not. `startDebug` sets it from the address, and a test sets it. */
export function setDebugging(on: boolean): void {
	running = on
}

/**
 * Starts the debug tools when the address holds the flag. Call it in the client
 * entry before the root hydrates, so the tools see the script calls of the
 * hydration. A load that fails leaves the tools off, and the page still
 * hydrates.
 */
export function startDebug(): Promise<void> {
	setDebugging(readDebugFlag(location.search))

	if (!running) return Promise.resolve()

	return import('./tools.ts').then(({ startTools }) => startTools(), noop)
}
