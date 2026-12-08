'use client'

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'

/**
 * Gives a ref that reads `true` while the effects of the component are mounted.
 * It reads `false` before the first effect and after the unmount. It also reads
 * `false` while a hidden `<Activity>` holds the component, though the state of
 * the component stays. A callback that runs later, such as the settle of a
 * promise, reads it to change nothing once the component is gone. Do not use it
 * to drop work that must finish when the content shows again. Read it only in
 * an effect, an event, or a callback.
 *
 * @returns The ref of the mount.
 * @internal
 */
export function useMountedRef(): RefObject<boolean> {
	const mountedRef = useRef(false)

	useEffect(() => {
		mountedRef.current = true

		return () => {
			mountedRef.current = false
		}
	}, [])

	return mountedRef
}
