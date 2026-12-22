'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useId, useMemo, useState } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/mark'
import type { Orientation } from '../../types/orientation'
import { MarkScopeContext, useMarkMotionReader, useMarkScope, useMarkSpeed } from './context'
import type { MarkAxis, MarkScopeState } from './mark-travel'
import { arriveMark, leaveMark } from './mark-travel'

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
	 * no motion. Under reduced motion, or with the Mark motion setting
	 * `'reduced'` of `AppearanceProvider`, a mark fades to the next item and
	 * does not travel. With the setting `'none'`, the marks never move.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
	/**
	 * Whether the marks follow a flow of text, such as the lit word of a
	 * read-along. A mark then travels on each change of the active item, also
	 * on a change that the page makes with no press or key of the reader. It
	 * travels only along a line: a move to an item on another line dissolves,
	 * so the mark does not cross the text. The travel is faster and has no
	 * stretch. In a dissolve, the new mark shows at once, so that a brief item
	 * also shows its mark, and only the mark that left fades.
	 *
	 * @defaultValue false
	 */
	flow?: boolean
}

/**
 * Opens the scope of the marks of one group of items, such as a nav or a row
 * of tabs. Put one around each group that holds a {@link Mark}.
 *
 * @remarks A mark travels only from a mark of its own scope. Each mark
 * outside a `MarkScope` is in one shared scope. Thus a mark can travel in
 * from a different group that changes in the same commit, such as two navs
 * that follow the same route. The scope also gives the axis of
 * the travel (`orientation`), turns the motion of its marks off
 * (`animate`), and lets its marks follow a flow of text (`flow`).
 * @see {@link Mark}
 */
export function MarkScope({ children, orientation, animate = true, flow = false }: MarkScopeProps) {
	const ink = useId()

	const [state] = useState<MarkScopeState>(() => ({ handoffs: [], ink }))

	const axis: MarkAxis = orientation && (orientation === 'horizontal' ? 'x' : 'y')

	const value = useMemo(() => ({ state, axis, animate, flow }), [state, axis, animate, flow])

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
 * To use it, put the group in a {@link MarkScope}. Make each item
 * `relative`. Render a `Mark` only in the active item. Give the label of each
 * item `relative z-1`, so that the label paints over a mark that travels
 * across it.
 *
 * @remarks The mark moves only when the reader changes the active item: when
 * a mark of its {@link MarkScope} leaves and this mark arrives in the same
 * commit, and the last press or key of the reader was in the group of the two
 * items. It then travels from the box of the mark that left, and fits the
 * shape of its item.
 * It stretches a little at the middle of the travel, to at most a tenth longer
 * than the longer of the two boxes, and arrives at the size of its item in the
 * same motion. A far travel takes more time, so it glides.
 * The group is the nearest element that holds the two items, or the
 * nearest element around it with `data-mark-group`. A host gives its root
 * `data-mark-group` when its controls move the mark from outside the items,
 * such as the Next button of a pagination. A change that the page makes, such
 * as a new route from a search, or a link outside the group, paints the mark
 * at its new item at once. In a scope with `flow`, each change moves the
 * mark with no press or key, along a line, and a move to another line
 * dissolves. The travel is then faster and has no stretch, and a dissolve shows
 * the new mark at once. Each press or key moves the mark one time, so a
 * later change with no new input, such as a step of the history or a scroll,
 * also paints at once. A press that is still down, such as a drag across the
 * items, moves it at each change. A held key moves it with no travel after
 * its first press: each repeat of the key paints the mark at once.
 * A move of the page, a resize, an exit, or a
 * hidden `<Activity>` that shows the mark again never moves it: the mark stays
 * on its item. In a scope with `animate` off, or with the Mark motion setting
 * `'none'` of `AppearanceProvider`, it paints at its item with no motion.
 * Under reduced motion, or with the setting `'reduced'`, it dissolves and does
 * not travel. The mark that left fades its color out at its item. At the same
 * time, this mark fades its color in at its item. A copy of the mark that left
 * paints the fade out, and goes away when the fade ends. A press back during
 * a dissolve turns it back from the color that each mark shows. The ink of
 * each label fades with the mark under it, and no label splits.
 * Decorative (`pointer-events-none`): it never takes a press.
 *
 * The focus ring of each item stays native, and moves at once with the focus.
 * One focus is different: the key that moves the mark also moves the focus
 * from the item that the mark leaves to the item of this mark, as an arrow key
 * in a Segment does. While the mark travels, it then carries the focus ring of
 * its item, so the ring and the mark arrive together. Only a solid outline
 * rides, as the focus ring of each item of the library is. The ring keeps the
 * width and the gap of the outline, and paints in the focus colors, also with
 * the `aurora` Focus setting. At rest, the outline of the item shows again at
 * the same place. A focus that came to the item before the mark keeps its ring at
 * the item. A mark that does not travel, such as a mark that dissolves, and
 * each mark under forced colors, carries no ring.
 *
 * A label can take a different ink on the wash of a mark. A host of the
 * library then gives each label the attributes of `useMarkLabel`: the id of
 * its scope, and `data-marked` while its item holds the mark. The host gives
 * the ink of the label on the mark with `data-marked`. While the mark
 * travels, each label near its route splits at the edge of the mark. The
 * label hides, and two copies paint over it: inside the mark, a copy with
 * `data-marked`, and outside it, a copy with no `data-marked`. Thus the ink
 * of each glyph changes where the mark covers it, in the frame of the mark.
 * The label still takes each press. The copies exist only during a travel, so
 * the markup, the accessibility tree, and a search of the page stay the same.
 * Under forced colors, no label splits.
 * @see {@link MarkScope}
 */
export function Mark({ className, ref, ...props }: MarkProps) {
	const { state, axis, flow } = useMarkScope()

	const motion = useMarkMotionReader()

	const speed = useMarkSpeed()

	const travel = useCallback(
		(marker: HTMLSpanElement | null) => {
			if (marker === null) return undefined

			const stop = arriveMark(marker, state, { axis, flow }, motion(), speed)

			return () => {
				leaveMark(marker, state)

				stop?.()
			}
		},
		[state, axis, flow, motion, speed],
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
