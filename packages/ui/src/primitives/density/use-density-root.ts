import { useSyncExternalStore } from 'react'
import { type DensityStep, readRootDensity } from '../../core/density/steps'
import { createListenerRegistry } from '../../utilities/listener-registry'

/**
 * Reads the step on the root element: the scope of the app. It returns `md`
 * when the root has no class for a step.
 */
function getSnapshot(): DensityStep {
	return readRootDensity(document.documentElement)
}

/**
 * One `MutationObserver` on the root element for every reader. It watches the
 * `class` attribute, which holds the step. The registry has one key.
 */
const registry = createListenerRegistry<Element, MutationRecord[]>({
	source: () => document.documentElement,
	attach: (root, _key, listener) => {
		const observer = new MutationObserver(listener)

		observer.observe(root, { attributes: true, attributeFilter: ['class'] })

		return () => observer.disconnect()
	},
})

/** Calls `listener` when the class of the root element changes. */
function subscribe(listener: () => void) {
	return registry.subscribe('class', listener)
}

/**
 * The step of the server render and of the hydration render. The server has
 * no root element to read, so it renders the `md` step. In the browser, the
 * hydration render reads the root, which holds the stored step from the first
 * paint, so the step does not change after hydration.
 */
function getServerSnapshot(): DensityStep {
	if (typeof document === 'undefined') return 'md'

	return getSnapshot()
}

/**
 * Returns the step on the root element, the scope of the app, and renders
 * again when it changes.
 *
 * @remarks
 * The server writes the stored step on the root before the first
 * paint, so each stepped `density-*` class is correct at once. A JS value
 * cannot be correct on the server, which has no root element to read, so the
 * server render takes `md`. The hydration render reads the root, so a reader
 * of the step does not render again after hydration. Thus the step can differ
 * between the server render and the hydration render, and a reader must not
 * put it in the markup. Such a reader waits on `useHydrated`.
 * `stored-choice-boundary.test.ts` lists each reader.
 *
 * @internal
 */
export function useDensityRoot(): DensityStep {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
