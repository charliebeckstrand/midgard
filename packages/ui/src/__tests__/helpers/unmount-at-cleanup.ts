import { act } from '@testing-library/react'
import type { Root } from 'react-dom/client'

/** The roots that the current test made itself, until the cleanup after it. */
const roots = new Set<Root>()

/**
 * Unmounts `root` in the cleanup after the current test, at the same time as
 * the roots of `render`.
 *
 * @remarks
 * A test that calls `createRoot` or `hydrateRoot` itself makes a root that
 * RTL's `cleanup` does not know. An `onTestFinished` unmount runs after each
 * `afterEach`, and these hooks let the event loop run outside `act`. A timer of
 * the tree, such as a debounce, can then update it outside `act`, and the
 * console guard fails the test. Thus each setup calls {@link cleanupRoots}
 * directly after `cleanup`, in the same `afterEach`.
 *
 * Give the root to this function where the test makes it, so that the cleanup
 * unmounts it also when a later line throws.
 *
 * @param root - The root that the test made.
 * @returns The root, so a test can make and give it in one expression.
 *
 * @example
 * ```typescript
 * const root = unmountAtCleanup(createRoot(container))
 * ```
 */
export function unmountAtCleanup(root: Root): Root {
	roots.add(root)

	return root
}

/**
 * Unmounts each root that the test gave to {@link unmountAtCleanup}, in `act`.
 * Each setup calls it directly after `cleanup`.
 */
export function cleanupRoots(): void {
	const made = [...roots]

	roots.clear()

	for (const root of made) act(() => root.unmount())
}
