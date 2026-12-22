'use client'

import { useCallback, useMemo, useState } from 'react'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import { useStableValue } from '../../../hooks/use-stable-value'
import { sameMembers } from '../../../utilities/same-elements'

/** What {@link useLandedHidden} gives a chart. @internal */
export type LandedHidden = {
	/** The series that the layout leaves out: the hidden set, less each exit that has not landed. */
	landed: ReadonlySet<number>
	/**
	 * Lands the exits of a presence of marks. Give it to the `onExitComplete` of
	 * the layer that draws the series, which calls it with the series of that
	 * layer when each exit in it has played. It keeps one identity for the mount.
	 */
	land: (series: Iterable<number>) => void
}

/**
 * Whether a hidden mark plays its exit: on an animated chart that has a width.
 * A frame with no width draws no marks, so no exit can land there.
 *
 * @internal
 */
export function playsExit(animate: boolean | undefined, width: number): boolean {
	return Boolean(animate) && width > 0
}

/** The held set when no exit plays. */
const NONE: ReadonlySet<number> = new Set()

/**
 * The series that the layout leaves out: the hidden set, less each series whose
 * exit has not landed. While a hidden series plays its exit, the rest of the
 * chart keeps its place. When the exit lands, the layout closes the gap. A
 * toggle that shows a series lays out at once, so the layout makes room before
 * the series reveals.
 *
 * @remarks The layer that draws a series owns its exit, so the exit, and not a
 * clock, ends the hold. Motion counts the marks that exit: the `onExitComplete`
 * of a presence fires when the last of them leaves. A second hide in the same
 * layer therefore holds both series until both exits land. Each layer lands
 * only its own series, so a combo chart that hides a bar series and then a line
 * series closes each gap when its own exit lands.
 *
 * A mark that unmounts never lands, so two events end each hold at once. A new
 * `generation` replays the marks out and then in, and the layout of the new
 * generation leaves out each hidden series. A static chart, or a
 * reduced-motion preference, plays no exit, so it never holds.
 *
 * @param hidden - The series toggled off, from {@link useChartToggle}.
 * @param animate - Whether a hidden mark plays its exit ({@link playsExit}).
 * @param generation - The generation of the marks that play the exits (see
 * `ChartGeneration`), or `undefined` for marks that change in place.
 * @internal
 */
export function useLandedHidden(
	hidden: ReadonlySet<number>,
	animate: boolean | undefined,
	generation?: string,
): LandedHidden {
	const still = usePrefersReducedMotion()

	const holds = Boolean(animate) && !still

	// The hidden series whose exit has not landed.
	const [heldState, setHeld] = useState(NONE)

	let held = heldState

	// The inputs of the last render, to find each series that a toggle hides. A
	// chart that holds nothing keeps no set, so a toggle does not render the
	// chart body again to copy the set.
	const tracked = holds ? hidden : null

	const [seen, setSeen] = useState({ hidden: tracked, generation })

	// A set during render replaces this render at once. This render reads the
	// new held set too, so no part of it lays out the toggle before the hold.
	if (seen.hidden !== tracked || seen.generation !== generation) {
		held =
			tracked === null || seen.hidden === null || seen.generation !== generation
				? NONE
				: nextHeld(heldState, seen.hidden, tracked)

		setSeen({ hidden: tracked, generation })

		setHeld(held)
	}

	const land = useCallback(
		(series: Iterable<number>) =>
			setHeld((current) => {
				if (current.size === 0) return current

				const next = new Set(current)

				for (const index of series) next.delete(index)

				if (next.size === current.size) return current

				return next.size === 0 ? NONE : next
			}),
		[],
	)

	const left = useMemo(
		() => (held.size === 0 ? hidden : new Set([...hidden].filter((index) => !held.has(index)))),
		[hidden, held],
	)

	// Held by content, so a hide that the hold keeps out of the layout hands the
	// chart body the set it already lays out, and the body runs no geometry.
	const landed = useStableValue(left, sameMembers)

	return { landed, land }
}

/**
 * The held set after a toggle: each series that the toggle hides joins it, and
 * each series that the toggle shows leaves it.
 */
function nextHeld(
	held: ReadonlySet<number>,
	before: ReadonlySet<number>,
	after: ReadonlySet<number>,
): ReadonlySet<number> {
	const next = new Set([...held].filter((index) => after.has(index)))

	for (const index of after) if (!before.has(index)) next.add(index)

	return next.size === 0 ? NONE : next
}
