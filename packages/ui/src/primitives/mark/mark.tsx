'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, type ReactNode, useCallback, useMemo, useState } from 'react'
import { cn } from '../../core/cn'
import { createContext } from '../../core/create-context'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { k } from '../../recipes/kata/mark'
import type { Orientation } from '../../types/orientation'
import { arriveMark, leaveMark, type MarkAxis, type MarkScopeState } from './mark-travel'

/**
 * The travel scope that a `MarkScope` opens: the state of its handoffs, the
 * axis of the travel, and whether its marks move.
 *
 * @internal
 */
type MarkScopeValue = { state: MarkScopeState; axis: MarkAxis; animate: boolean }

/** The scope of a mark outside each `MarkScope`: one scope for all of them. */
const GLOBAL_SCOPE: MarkScopeValue = { state: { handoffs: [] }, axis: undefined, animate: true }

const [MarkScopeContext, useMarkScope] = createContext<MarkScopeValue>('MarkScope', {
	default: GLOBAL_SCOPE,
})

/**
 * Whether the marks of the nearest {@link MarkScope} move, from its `animate`.
 * Reduced motion is not part of the value.
 *
 * @internal
 */
export function useMarkAnimate(): boolean {
	return useMarkScope().animate
}

/** Props for {@link MarkScope}: the group whose marks travel to each other. */
export type MarkScopeProps = {
	/** The group of items, such as a nav or a row of tabs. */
	children: ReactNode
	/**
	 * The axis of the items of the group. The mark travels only along this axis.
	 * Give it only when each item of the group has the same box on the other
	 * axis, such as a row of tabs.
	 *
	 * @defaultValue `undefined`: the mark travels on the two axes.
	 */
	orientation?: Orientation
	/**
	 * Whether the marks of the group move: a mark travels to the next active
	 * item, and dips on a press. Set `false` to paint each mark at its item with
	 * no motion. Under reduced motion, the marks never move.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
}

/**
 * Scopes the marks of one group of items, such as a nav or a row of tabs. A
 * {@link Mark} travels only from a mark of its own scope, never from a mark of
 * a sibling group.
 *
 * @see {@link Mark}
 */
export function MarkScope({ children, orientation, animate = true }: MarkScopeProps) {
	const [state] = useState<MarkScopeState>(() => ({ handoffs: [] }))

	const axis: MarkAxis = orientation && (orientation === 'horizontal' ? 'x' : 'y')

	const value = useMemo(() => ({ state, axis, animate }), [state, axis, animate])

	return <MarkScopeContext value={value}>{children}</MarkScopeContext>
}

/**
 * Props for {@link Mark}. The `<span>` of the mark takes the rest, except
 * `children` and `style`: the travel writes the inline style, so CSS gives the
 * shape.
 */
export type MarkProps = Omit<ComponentProps<'span'>, 'children' | 'style'>

/**
 * The mark of the active item of a group, such as the current tab or page. It
 * fills its item, behind the label, and takes its shape from CSS: the kata of
 * the host gives its radius, its color, and its form with `className`.
 *
 * @remarks The mark moves only when the active item changes: when a mark of
 * its {@link MarkScope} leaves and this mark arrives in the same commit. It then
 * travels from the box of the mark that left, with its leading edge first, and
 * fits the shape of its item. Along the travel, it is at most a quarter longer
 * than the longer of the two boxes, and a far travel takes more time, so it
 * glides.
 * A move of the page, a resize, an exit, or a
 * hidden `<Activity>` that shows the mark again never moves it: the mark stays
 * on its item. Under reduced motion, or in a scope with `animate` off, it
 * paints at its item with no travel.
 * Decorative (`pointer-events-none`): it never takes a press.
 *
 * The mark is `absolute` and fills its item, so the item is `relative`. Give
 * the label of each item `relative z-1`, so that it paints over a mark that
 * travels across it.
 * @see {@link MarkScope}
 */
export function Mark({ className, ref, ...props }: MarkProps) {
	const { state, axis, animate } = useMarkScope()

	const reduce = usePrefersReducedMotionReader()

	const travel = useCallback(
		(marker: HTMLSpanElement | null) => {
			if (marker === null) return undefined

			const stop = arriveMark(marker, state, axis, !animate || reduce())

			return () => {
				leaveMark(marker, state)

				stop?.()
			}
		},
		[state, axis, animate, reduce],
	)

	const setMarker = useComposedRefs(ref, travel)

	return (
		<span
			data-slot="mark"
			{...props}
			ref={setMarker}
			className={cn('pointer-events-none absolute inset-0', k().base, className)}
		/>
	)
}
