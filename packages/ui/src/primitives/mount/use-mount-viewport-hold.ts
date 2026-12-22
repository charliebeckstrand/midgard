'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
import type { Mount } from './mount'
import type { MountHoldState } from './use-mount'
import { useMountHold } from './use-mount'

/** What {@link useMountViewportHold} gives the box that it gates. @internal */
export type MountViewportHold = {
	/** The hold of the content. Render the fallback while it is not present. */
	hold: MountHoldState
	/** Whether the box is in the viewport, or within the margin of it. */
	inView: boolean
}

/**
 * Room around the viewport that also counts as in view. `rootMargin` widens the
 * window, and `scrollMargin` widens each scroll box between it and the content,
 * such as the scroller of a chat transcript. A browser with no `scrollMargin`
 * (Safari before 26) ignores it, and the content of a scroll box then mounts at its
 * first pixel in view.
 */
const NEAR = { rootMargin: '200px', scrollMargin: '200px' }

/**
 * Holds the content of a box back until the box comes near the viewport: the
 * gate of a chat embed and a dashboard tile. `lazy` mounts the content at the
 * first sight, and keeps it. `active` also unmounts it when the box leaves. A
 * margin of 200 pixels prepares the content just before the reader reaches it.
 *
 * @remarks
 * The server and the hydration render give an absent hold, so the box shows its
 * fallback there. An observer cannot run on the server, and the client must
 * hydrate the same markup. The gate therefore opens only after hydration.
 *
 * `always` takes no gate, because its content is live from the first render.
 * A caller renders that content bare, with no observer.
 *
 * @param ref - The box to observe. It stays in the DOM while the content is held back.
 * @param mount - The policy of the content: `lazy` or `active`.
 * @param options - `seen`: whether the content is active before the box is in
 * view, as for a box that the reader reached before a remount.
 * @returns The {@link MountViewportHold} of the box.
 * @internal
 */
export function useMountViewportHold(
	ref: RefObject<Element | null>,
	mount: Exclude<Mount, 'always'>,
	options?: { seen?: boolean },
): MountViewportHold {
	const [inView, setInView] = useState(false)

	useEffect(() => {
		const box = ref.current

		if (box === null) return

		const observer = new IntersectionObserver((entries) => {
			const near = entries.at(-1)?.isIntersecting ?? false

			setInView(near)

			// `active` must see the box leave the viewport, so its observer stays
			// connected. `lazy` needs only the first sight.
			if (near && mount !== 'active') observer.disconnect()
		}, NEAR)

		observer.observe(box)

		return () => observer.disconnect()
	}, [ref, mount])

	const hydrated = useHydrated()

	const hold = useMountHold(hydrated && (inView || (options?.seen ?? false)), mount)

	return { hold, inView }
}
