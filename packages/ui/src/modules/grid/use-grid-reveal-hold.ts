'use client'

import type { Ref, RefCallback } from 'react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import type { MountHoldState } from '../../primitives/mount/use-mount'
import { useMountTransitionHold } from '../../primitives/mount/use-mount-transition-hold'
import { forceStyleFlush } from '../../utilities/force-style-flush'

/** The animated property of the reveal. Only its transitions land the collapse. @internal */
export const REVEAL_PROPERTY = 'grid-template-rows'

/** What {@link useGridRevealHold} hands a collapsible row. */
export type GridRevealHold = {
	/** Pass to `<MountHold>` around the row. */
	hold: MountHoldState
	/**
	 * Whether the reveal renders open: the `data-open` its track tweens on. It
	 * trails `expanded` by one commit as the row wakes, so drive the track from
	 * this and the row's semantics (`aria-hidden`, `inert`) from `expanded`.
	 */
	open: boolean
	/**
	 * The callback ref of the row. The hold reads the reveal transitions of the
	 * cells under the row. It also gives the node to the ref that the caller
	 * passed.
	 */
	attachRow: RefCallback<HTMLTableRowElement>
}

/**
 * Gives `node` to `ref` as React does, and returns the detach: a callback ref
 * that returns a cleanup gets the cleanup, and any other callback ref gets
 * `null`.
 *
 * @internal
 */
function attachRef<T>(ref: Ref<T> | undefined, node: T): () => void {
	if (!ref) return () => {}

	if (typeof ref !== 'function') {
		ref.current = node

		return () => {
			ref.current = null
		}
	}

	const cleanup = ref(node)

	return () => {
		if (typeof cleanup === 'function') cleanup()
		else ref(null)
	}
}

/**
 * Holds a collapsible grid row so a collapsed one rests in
 * `<Activity mode="hidden">` instead of rendering behind a zero-height reveal.
 *
 * @remarks
 * A grouped or master-detail body with no window mounts every leaf, total,
 * and detail row whatever its expansion. Each body render walks all of
 * them. Resting the collapsed ones moves that work off the visible commit. It
 * still runs, at the lower priority a hidden Activity renders under. The commit
 * the user waits on carries the expanded rows alone.
 *
 * The hold has to wait for the reveal, since `display: none` cannot tween
 * `grid-template-rows`. A hide on the toggle would snap a collapsing row away
 * instead of letting it shrink. The hold reads the reveal transitions of the
 * cells under the row after the collapse commits, and rests the row when they
 * land (`useMountTransitionHold`). A cancel lands too: a collapse that an
 * ancestor's `display: none` interrupts rests the row. A collapse that runs no
 * transition rests the row in that commit. This is so under
 * `prefers-reduced-motion`, where the recipe drops the transition
 * (`motion-reduce:transition-none`), and the hold needs no copy of that rule.
 *
 * Rows always exist here (`mount="always"`): the module renders every leaf of
 * every group, and this changes only whether a collapsed one is live.
 *
 * The rest is also why {@link GridRevealHold.open} exists apart from `expanded`.
 * A transition needs two rendered styles to run between, and a resting row has
 * none: it sits at `display: none`. A wake that lifted the hold and opened the
 * track in one commit would give the browser its first style already open. The
 * row would snap. The wake therefore takes two commits. The row comes back on
 * screen at the closed track, a forced style flush records that, and only then
 * does the track open. A collapse keeps its single commit, since the row it
 * starts from is on screen already. An open under reduced motion also takes two
 * commits, but it forces no flush, since it has no transition to prime. Both
 * commits come before the paint.
 *
 * A windowed body mounts a row only when it is in the window. A row that
 * mounts open therefore has no closed style to run from. With `enter`, an open
 * row mounts at the closed track and then takes the same wake as a row that
 * comes back from a rest. The flag acts only at the mount.
 *
 * @param expanded - Whether the row's group is open.
 * @param enter - Whether an open row mounts closed and opens over the transition.
 * @param ref - The ref that the caller gives the row, such as the measure ref of a window.
 * @returns The row's {@link GridRevealHold}.
 * @internal
 */
export function useGridRevealHold(
	expanded: boolean,
	enter = false,
	ref?: Ref<HTMLTableRowElement>,
): GridRevealHold {
	const readReducedMotion = usePrefersReducedMotionReader()

	const rowRef = useRef<HTMLTableRowElement>(null)

	const hold = useMountTransitionHold(rowRef, expanded, 'always', REVEAL_PROPERTY)

	const [open, setOpen] = useState(expanded && !enter)

	// A collapse closes the track in the commit the toggle lands in, so the reveal
	// starts to shrink from the row's first closed frame: the same edge that
	// `aria-hidden` and `inert` take. Adjusted during render, so no commit passes
	// with the row closed and its track still open.
	if (!expanded && open) setOpen(false)

	const opening = expanded && !open

	useLayoutEffect(() => {
		if (!opening) return

		// This commit lifted the rest, so the row is back on screen at the closed
		// track, but the browser has not read that style yet, and the open one is
		// a render away. Force the flush that records it, and the transition has a
		// style to run from. Layout is clean for the other rows of a group that
		// wakes together, so the flush costs one reflow for the whole toggle. Under
		// reduced motion the recipe has no transition to prime, so the open needs
		// no flush.
		if (!readReducedMotion()) forceStyleFlush()

		setOpen(true)
	}, [opening, readReducedMotion])

	// A callback, so no ref passes through the render, which the React Compiler
	// does not allow.
	const attachRow = useCallback(
		(node: HTMLTableRowElement) => {
			rowRef.current = node

			const detach = attachRef(ref, node)

			return () => {
				rowRef.current = null

				detach()
			}
		},
		[ref],
	)

	return { hold, open, attachRow }
}
