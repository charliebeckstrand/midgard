'use client'

import type { KeyboardEvent } from 'react'
import { useRef } from 'react'
import { announce } from '../../core/announcer'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { Splitter } from '../../primitives/splitter/splitter'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { useTouchTap } from '../../primitives/touch/use-touch-tap'
import { k } from '../../recipes/kata/grid'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { isPrimaryPress } from '../../utilities/primary-press'
import { describeResize } from './engine/grid-announcements'
import {
	COLUMN_RESIZE_PAGE_STEP,
	COLUMN_RESIZE_STEP,
	GRID_STATUS_DEBOUNCE_MS,
} from './engine/grid-constants'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnDrag, GridColumnResizeActions } from './engine/grid-table/resize-view'

/** Props for {@link GridColumnResizeHandle}. @internal */
type GridColumnResizeHandleProps = {
	id: string | number
	label: string
	/** The width of the column (px). */
	size: number
	/** The resize bounds of the column (px). */
	min: number
	max: number
	actions: GridColumnResizeActions
	resizing: boolean
}

/**
 * Resize separator on a resizable column header's trailing edge: a focusable
 * window-splitter sized to the header. It starts a pointer drag-resize, and the
 * keys of the {@link Splitter} step the width. The arrows move the trailing edge on
 * screen, so ArrowLeft widens the column of a right-to-left header. A double-click or a double tap
 * auto-sizes the column to its content. Its always-visible grip is the
 * `aria-hidden` child.
 *
 * The press of the handle is {@link useTouchAxis} along the x axis. A mouse
 * drags from its press. A finger or a pen drags only when it moves along the x
 * axis past the slop of a tap, so a swipe along the y axis scrolls the page
 * from the handle too. Escape and the other cancels of the press end the drag,
 * and the column gets the width of the start again.
 *
 * A touch screen does not send a double-click for each double tap: the root
 * `touch-action: manipulation` of `ui` stops it on iOS. Thus the handle finds
 * the double tap itself. Each second tap of a run of taps of
 * {@link useTouchTap} is a double tap, so a third tap starts a new pair. The
 * run gives the time and the distance between the taps. A press that travels
 * or holds is not a tap, and it ends the run. A tap starts no drag, so the
 * double tap auto-sizes the column at once. A double tap that also sends a
 * double-click auto-sizes it twice, which is one auto-size.
 *
 * @internal
 */
export function GridColumnResizeHandle({
	id,
	label,
	size,
	min,
	max,
	actions: resize,
	resizing,
}: GridColumnResizeHandleProps) {
	const intl = useIntl()

	// A nudge or an auto-size lands in a later commit than the key press, so the
	// timer calls a stable event, which reads the width of the newest commit.
	const announceWidth = useStableEvent(() => announce(describeResize(intl, label, size)))

	// Debounce the post-resize announcement so a run of keyboard nudges settles into
	// one polite message rather than chattering on every keystroke (WCAG 4.1.3).
	const announceTimer = useTimeout()

	function announceSettledWidth() {
		announceTimer.set(announceWidth, GRID_STATUS_DEBOUNCE_MS)
	}

	function autoSize() {
		resize.autoSizeColumn(id)

		announceSettledWidth()
	}

	const touch = useTouchTap((_clientX, _clientY, count) => {
		if (count % 2 === 0) autoSize()
	})

	// The drag of the press, once it starts. It is `null` when the grid refuses it.
	const dragRef = useRef<GridColumnDrag | null>(null)

	// The handle of the press, which the press focuses, and whose direction says
	// on which side the trailing edge of the column is.
	const handleRef = useRef<HTMLElement | null>(null)

	// The resize cursor stays on the page for the whole drag, over a cell or a
	// control with a cursor of its own. A handle that unmounts during a drag, such
	// as at a change of the columns, cancels the press, so the grid does not stay
	// in a resize.
	const { ref: holdRef, ...press } = useTouchAxis({
		orientation: 'horizontal',
		disabled: false,
		cursor: 'col-resize',
		onStart: (point, start) => {
			// The press calls `preventDefault`, so the browser does not focus the
			// handle. The press focuses it, so the arrow keys resize next.
			focusFromInput(handleRef.current, { preventScroll: true })

			if (start === 'tap') return false

			const handle = handleRef.current

			dragRef.current = handle && resize.startResize(id, point.x, isRtl(handle))

			return dragRef.current !== null
		},
		onMove: (point) => dragRef.current?.move(point.x),
		onCancel: () => {
			dragRef.current?.cancel()

			dragRef.current = null
		},
		onEnd: () => {
			dragRef.current?.end()

			dragRef.current = null
		},
	})

	// Enter auto-sizes the column to its content, the keyboard twin of the double-click. The
	// splitter owns the other keys of the window splitter (WCAG 4.1.2).
	function handleKeyDown(event: KeyboardEvent<HTMLHRElement>) {
		if (event.key !== 'Enter' || hasBrowserModifier(event)) return

		event.preventDefault()

		autoSize()
	}

	return (
		<Splitter
			ref={holdRef}
			label={intl.formatMessage(gridMessages.resizeColumn, { column: label })}
			orientation="vertical"
			value={size}
			valueText={intl.formatMessage(gridMessages.pixels, { width: Math.round(size) })}
			min={min}
			max={max < Number.MAX_SAFE_INTEGER ? max : undefined}
			data-resizing={dataAttr(resizing)}
			className={cn(k.resize.handle, k.resize.grip)}
			// The pointer events drive the drag. A plain mouse press stops here, so a
			// header that acts on `mousedown` does not act on a press of its handle.
			onMouseDown={(event) => {
				if (isPrimaryPress(event)) event.stopPropagation()
			}}
			onPointerDown={(event) => {
				// dnd-kit rides `pointerdown`. When the whole header is a reorder drag
				// handle it listens for `pointerdown` on the enclosing `<th>`, so a
				// press on this separator does not start a column drag alongside the
				// resize.
				event.stopPropagation()

				touch.onPointerDown(event)

				handleRef.current = event.currentTarget

				press.onPointerDown(event)
			}}
			onPointerMove={(event) => {
				touch.onPointerMove(event)

				press.onPointerMove(event)
			}}
			onPointerUp={(event) => {
				touch.onPointerUp(event)

				press.onPointerUp(event)
			}}
			onPointerCancel={(event) => {
				touch.onPointerCancel()

				press.onPointerCancel(event)
			}}
			onLostPointerCapture={press.onLostPointerCapture}
			onClick={(event) => event.stopPropagation()}
			onDoubleClick={(event) => {
				// Double-click auto-sizes the column to its content: the pointer
				// twin of the Enter key, and the "Auto-size this column" context-menu
				// action. The two mouse presses also register two drag-resizes without
				// motion. They move no width, so they take no width control.
				event.stopPropagation()

				autoSize()
			}}
			step={COLUMN_RESIZE_STEP}
			pageStep={COLUMN_RESIZE_PAGE_STEP}
			onValueChange={(next) => {
				resize.nudge(id, next - size)

				announceSettledWidth()
			}}
			onKeyDown={handleKeyDown}
		/>
	)
}
