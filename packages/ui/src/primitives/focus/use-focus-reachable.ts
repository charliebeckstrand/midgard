'use client'

import { useEffect, useState } from 'react'
import { FOCUSABLE_SELECTOR, isTabbable } from './focus-tabbable'

/**
 * Whether `node` holds a descendant in the tab order ({@link isTabbable}),
 * re-measured as the subtree changes. Drives behavior that only makes sense around reachable
 * controls: a tabpanel's own tab stop, an interactive Tooltip's focus trap.
 *
 * @param node - The measured element, held as state from a callback ref
 * (`ref={setNode}`) rather than read from an object ref. Observation must
 * follow the node React attaches, and a portaled surface mounts its content a
 * commit after the consumer renders. A `RefObject` reports that arrival to
 * nothing, so the probe would read `null` once and never re-run.
 * @returns `false` until the post-mount effect measures, so a surface that
 * keys chrome off the result gets it on the commit after the node attaches.
 *
 * @remarks The `MutationObserver` watches only the attributes that the
 * selector of the tab stops reads. Unfiltered, every inline-style write would register, and Motion
 * writes `element.style` per frame. Any animation on or inside the subtree
 * would then re-run the query every frame.
 *
 * @internal
 */
export function useFocusReachable(node: HTMLElement | null): boolean {
	// The reading keeps its node, so a reading of an earlier node counts as
	// `false` with no extra render.
	const [reading, setReading] = useState<{ node: HTMLElement; has: boolean } | null>(null)

	useEffect(() => {
		if (!node) return

		const update = () => {
			const has = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).some(
				isTabbable,
			)

			setReading((prev) => (prev?.node === node && prev.has === has ? prev : { node, has }))
		}

		update()

		const observer = new MutationObserver(update)

		observer.observe(node, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['tabindex', 'disabled', 'href'],
		})

		return () => observer.disconnect()
	}, [node])

	return reading?.node === node && reading.has
}
