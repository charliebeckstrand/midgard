import { noop } from '../../utilities/noop.ts'

// The debug tools of the docs. They are off by default, and `?debug` in the
// address turns them on for the tab. `tools.ts` loads only then, so a page
// with no flag loads no part of them.

/** The key of the flag in `sessionStorage`. */
const KEY = 'docs:debug'

/**
 * Whether the debug tools run in this tab. `?debug` turns them on, and
 * `?debug=off` turns them off. The tab keeps the last choice in `storage`, so
 * the tools stay on through a navigation and a reload. With no storage, the
 * flag of the address alone decides.
 */
export function readDebugFlag(
	search: string,
	storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined,
): boolean {
	const flag = new URLSearchParams(search).get('debug')

	try {
		if (flag === 'off') storage?.removeItem(KEY)
		else if (flag !== null) storage?.setItem(KEY, '1')

		return flag === null ? storage?.getItem(KEY) === '1' : flag !== 'off'
	} catch {
		return flag !== null && flag !== 'off'
	}
}

/** The `sessionStorage` of the page, or nothing where the storage throws. */
function getSession(): Storage | undefined {
	try {
		return sessionStorage
	} catch {
		return undefined
	}
}

/**
 * Starts the debug tools when the flag of the tab is on. Call it in the client
 * entry before the root hydrates, so the tools see the script calls of the
 * hydration. A load that fails leaves the tools off, and the page still
 * hydrates.
 */
export function startDebug(): Promise<void> {
	if (!readDebugFlag(location.search, getSession())) return Promise.resolve()

	return import('./tools.ts').then(({ startTools }) => startTools(), noop)
}
