'use client'

import { useState } from 'react'

/**
 * Whether an item is the initial scroll target of its scroller
 * (`scroll-initial-target`). The item is the target while it stays current from
 * its mount. When it stops being current, it is not the target again. Thus the
 * server markup and the first layout put the item that is current at the load in
 * view, and a browser that applies a new target again does not scroll on a
 * later selection. The hook adjusts its state during render.
 *
 * @param current - Whether the item is current.
 * @internal
 */
export function useInitialTarget(current: boolean): boolean {
	const [initialTarget, setInitialTarget] = useState(current)

	if (initialTarget && !current) setInitialTarget(false)

	return initialTarget
}
