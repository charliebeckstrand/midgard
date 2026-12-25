'use client'

import { useComposedRefs } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { dataAttr } from '../../core/data-attr'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { useControlLock } from '../../primitives/control/context'
import { useIntl } from '../../primitives/intl/context'
import { Splitter } from '../../primitives/splitter/splitter'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { k } from '../../recipes/kata/dashboard'
import type { Orientation } from '../../types/orientation'
import { useDashboardActions } from './context'
import { dashboardMessages } from './dashboard-messages'
import type { DashboardCell } from './engine/dashboard-layout'
import type { DashboardResizeEdge, DashboardResizeRange } from './engine/dashboard-resize'
import type { DashboardResize } from './types'

/** Props for {@link DashboardResizeHandle}. @internal */
export type DashboardResizeHandleProps = {
	/** The id of the tile. */
	id: string
	/** The edge that the handle drives. */
	edge: DashboardResizeEdge
	/** The painted cell of the tile. */
	cell: DashboardCell
	/** The spans that a resize of the tile can reach. The splitter reports them, widened to hold the span of the cell. */
	range: DashboardResizeRange
	/** The name of the tile, for the accessible name of the splitter. */
	label: string
	/** Whether this tile resizes now. */
	resizing: boolean
	/** Receives the edge when the splitter takes the focus, and `null` when the focus leaves. */
	onFocusEdge: (edge: DashboardResizeEdge | null) => void
}

/** The axis that each edge drags along. The corner drags along both. */
const dragAxis: Record<DashboardResizeEdge, Orientation | undefined> = {
	e: 'horizontal',
	s: 'vertical',
	se: undefined,
}

/**
 * The cursor that one resize holds: the cursor of its splitter at rest. The corner
 * sits at the end edge, so a right-to-left tile slants the cursor the other way.
 */
function edgeCursor(edge: DashboardResizeEdge, rtl: boolean): DragCursor {
	if (edge === 'e') return 'ew-resize'

	if (edge === 's') return 'ns-resize'

	return rtl ? 'nesw-resize' : 'nwse-resize'
}

/**
 * One resize splitter of a tile in edit mode. A pointer drag resizes the tile
 * live. The keys of the {@link Splitter} step it by one grid unit, and Home and
 * End set the limits. Each key commits at once. The end edge sits on the left of
 * a right-to-left tile, so ArrowLeft widens the tile there. After each step, the focused splitter scrolls into view, so its focus
 * ring stays on screen. The corner takes the pointer only, because the two edges
 * already serve the keyboard. A finger or a pen drags an edge only once it moves
 * along the axis of the edge, so a swipe along the edge scrolls the page. The
 * corner drags along both axes, so it takes each touch. Each edge reports the
 * span on its axis in columns or rows, and the range that the limits of the
 * tile allow.
 *
 * @remarks
 * A saved span can be outside the limits, because the saved layout renders as
 * saved. The reported range then widens to hold the span, so the value never
 * falls outside it. The resize still clamps into the limits.
 *
 * @internal
 */
export function DashboardResizeHandle({
	id,
	edge,
	cell,
	range,
	label,
	resizing,
	onFocusEdge,
}: DashboardResizeHandleProps) {
	const intl = useIntl()

	const { startResize, resizeTo } = useDashboardActions()

	// The board refuses a resize while a lock holds. The handle says so, and it
	// stays in the tab order, as a locked button does.
	const locked = useControlLock()

	const horizontal = edge === 's'

	const span = horizontal ? cell.h : cell.w

	const least = Math.min(horizontal ? range.minH : range.minW, span)

	// The south edge of a free-form tile has no most height unless the tile sets one.
	const most = horizontal ? range.maxH : range.maxW

	// The span is in grid units, so the number alone does not say what it counts.
	const unit = horizontal ? dashboardMessages.rows : dashboardMessages.columns

	const ref = useRef<HTMLHRElement>(null)

	// The node of the splitter, as state, so the direction of the corner reads the
	// `dir` that its own CSS reads, inside a scope or not.
	const [node, setNode] = useState<HTMLElement | null>(null)

	const rtl = useIsRtl(node)

	// The steps of the resize of this splitter, from its start to its end.
	const resize = useRef<DashboardResize | null>(null)

	// A mouse and a press on the corner resize from the press. A finger or a pen on
	// an edge resizes from its first move along the axis of the edge, and a tap
	// resizes nothing. Escape, a lock, and an unmount end the resize as canceled.
	const { ref: holdRef, ...press } = useTouchAxis({
		orientation: dragAxis[edge],
		disabled: locked,
		cursor: edgeCursor(edge, rtl),
		onStart: (point, start) => {
			resize.current = start === 'tap' ? null : startResize(id, edge, point)

			return resize.current !== null
		},
		onMove: (point) => resize.current?.move(point),
		onCancel: () => resize.current?.cancel(),
		onEnd: () => {
			resize.current?.end()

			resize.current = null
		},
	})

	// A finger that drags the edge holds the page still.
	const setRef = useComposedRefs<HTMLElement>(ref, holdRef, setNode)

	// The span of the last check, so the scroll below runs on a new span only.
	const checkedSpan = useRef(span)

	// A keyboard step changes the span and not the scroll, so a step can push the focused
	// splitter past the fold. A pointer resize skips the scroll, because its edge follows the
	// pointer through a scroll, and the scroll then changes the span again.
	useLayoutEffect(() => {
		if (checkedSpan.current === span) return

		checkedSpan.current = span

		const el = ref.current

		if (resizing || el === null || el !== document.activeElement) return

		el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}, [span, resizing])

	const shared = {
		'data-slot': 'dashboard-resize-handle',
		'data-edge': edge,
		'data-resizing': dataAttr(resizing),
		'aria-disabled': ariaAttr(locked),
		className: k({ edge }).resize.handle,
		...press,
	}

	if (edge === 'se') return <div {...shared} ref={setRef} aria-hidden />

	return (
		<Splitter
			{...shared}
			ref={setRef}
			label={intl.formatMessage(dashboardMessages.resize, { label })}
			orientation={horizontal ? 'horizontal' : 'vertical'}
			value={span}
			valueText={intl.formatMessage(unit, { count: span })}
			min={least}
			max={most === undefined ? undefined : Math.max(most, span)}
			step={1}
			onFocus={() => onFocusEdge(edge)}
			onBlur={() => onFocusEdge(null)}
			onValueChange={(next) => resizeTo(id, edge, next)}
		/>
	)
}
