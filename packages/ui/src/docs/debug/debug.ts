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
 * Starts the debug tools when the address holds the flag. Call it in the client
 * entry before the root hydrates, so the tools see the script calls of the
 * hydration. A load that fails leaves the tools off, and the page still
 * hydrates.
 */
export function startDebug(): Promise<void> {
	if (!readDebugFlag(location.search)) return Promise.resolve()

	return import('./tools.ts').then(({ startTools }) => startTools(), noop)
}
