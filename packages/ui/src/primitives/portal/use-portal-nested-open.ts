'use client'

import { useIsPresent } from 'motion/react'

/**
 * The open state of a surface that can be in the content of another surface.
 * The surface closes with the surface around it.
 *
 * @remarks `AnimatePresence` holds the content of a closed surface at its last
 * open render for the exit, so the `open` of a nested surface stays true there.
 * The nested surface is in a portal of its own, so the `inert` of the outer one
 * does not cover it. Without this rule, a second press runs the action of a
 * nested Confirm again.
 *
 * @param open - The `open` of the surface.
 * @returns Whether the surface is open, and the surface around it too.
 * @internal
 */
export function usePortalNestedOpen(open: boolean): boolean {
	const present = useIsPresent()

	return open && present
}
