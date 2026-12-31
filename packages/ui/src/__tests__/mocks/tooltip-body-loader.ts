import { onTestFinished } from 'vitest'
import type { LazyModule } from '../../utilities/lazy-module'
import { noop } from '../../utilities/noop'
import { deferred } from '../helpers/deferred'

type Loader = typeof import('../../components/tooltip/tooltip-body-loader')

type Body = typeof import('../../components/tooltip/tooltip-body')

/**
 * The tooltip body loader for the browser tests. It loads the
 * real module, as the real loader does, and adds a hold that a case can set.
 * The real loader keeps the module for the life of the page, so a case could
 * not see a tooltip before the load. With the hold, a case renders a tooltip
 * that has no state, gives a first intent, and then releases the load.
 */
let body: Body | null = null

let pending: Promise<Body> | null = null

let gate: Promise<void> = Promise.resolve()

const listeners = new Set<() => void>()

function load(): Promise<Body> {
	const start = gate

	pending ??= start
		.then(() => import('../../components/tooltip/tooltip-body'))
		.then((module) => {
			// The next case can hold the loader before this import finishes.
			if (gate !== start) return module

			body = module

			for (const listener of listeners) listener()

			return module
		})

	return pending
}

/** The mocked module of the body. Its idle load starts at once. */
const tooltipBody: LazyModule<Body> = {
	load,
	read: () => body,
	subscribe(listener) {
		listeners.add(listener)

		return () => {
			listeners.delete(listener)
		}
	},
	idle() {
		void load()

		return noop
	},
}

/**
 * Holds the next load. A case that times out can resume after another hold.
 * Its release must open only its own gate.
 *
 * @returns The release of this hold.
 * @internal
 */
export function holdTooltipLoad(): () => void {
	const { promise, resolve } = deferred()

	body = null

	pending = null

	gate = promise

	// Restore the loaded module for the next case, even if this case fails.
	onTestFinished(async () => {
		resolve()

		if (gate === promise) await load()
	})

	return resolve
}

/** The mocked module, with the exports of the real loader. @internal */
export default async function mockTooltipBodyLoader(
	importOriginal: () => Promise<Loader>,
): Promise<Loader> {
	const real = await importOriginal()

	return { ...real, tooltipBody }
}
