'use client'

import type { KeyboardEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursor } from '../../hooks/use-drag-cursor'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import { useIntl } from '../../primitives/intl/context'
import { Splitter } from '../../primitives/splitter/splitter'
import type { AxisGate } from '../../primitives/touch/touch-axis-intent'
import { createAxisGate, holdTouchScroll } from '../../primitives/touch/touch-axis-intent'
import { useTouchTap } from '../../primitives/touch/use-touch-tap'
import { k } from '../../recipes/kata/grid'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { createPressOwner, isPrimaryPress } from '../../utilities/primary-press'
import { describeResize } from './engine/grid-announcements'
import {
	COLUMN_RESIZE_PAGE_STEP,
	COLUMN_RESIZE_STEP,
	GRID_STATUS_DEBOUNCE_MS,
} from './engine/grid-constants'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnDrag, GridColumnResizeActions } from './engine/grid-table/resize-view'

/** A press on the handle: where it went down, its intent, and its drag once it starts. */
type Press = {
	at: number
	rtl: boolean
	gate: AxisGate
	/** Whether the press drags. The drag is `null` when the engine refuses it. */
	drags: boolean
	drag: GridColumnDrag | null
}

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
 * The pointer events of the handle drive the drag. A mouse drags from its
 * press. A finger or a pen drags only when it moves along the x axis past the
 * slop of a tap (`createAxisGate`), so a swipe along the y axis scrolls the
 * page from the handle too. The handle captures the pointer from the press.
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
	// The resize cursor stays on the page for the whole drag, over a cell or a
	// control with a cursor of its own.
	useDragCursor(resizing, 'col-resize')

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

	// The press that can drag now. A second press, such as a palm under a pen,
	// starts no drag and does not take this one.
	const pressRef = useRef<Press | null>(null)

	const [owner] = useState(createPressOwner)

	function startDrag(press: Press) {
		press.drags = true

		press.drag = resize.startResize(id, press.at, press.rtl)
	}

	// A handle that unmounts during a drag, such as at a change of the columns,
	// gets no release. The drag ends here, so the engine does not stay in a resize.
	useEffect(() => () => pressRef.current?.drag?.end(), [])

	function handlePointerDown(event: PointerEvent<HTMLHRElement>) {
		// dnd-kit rides `pointerdown`. When the whole header is a reorder drag
		// handle it listens for `pointerdown` on the enclosing `<th>`, so a press on
		// this separator does not start a column drag alongside the resize.
		event.stopPropagation()

		// Only a plain primary press starts a drag-resize, and only while no pointer
		// drags. A context-menu gesture falls through, so the header's context menu
		// opens.
		if (!owner.claim(event)) return

		touch.onPointerDown(event)

		holdTextSelection(event)

		const press: Press = {
			at: event.clientX,
			rtl: isRtl(event.currentTarget),
			gate: createAxisGate(event, 'horizontal'),
			drags: false,
			drag: null,
		}

		pressRef.current = press

		// Capture holds the handle as the pointer target for the whole press, so the
		// moves and the release come here, and the cells under the pointer show no
		// hover. It starts at the press, also while the gate waits: a pen has no
		// implicit capture, and a pen that leaves the thin handle first would send
		// its release to another element.
		event.currentTarget.setPointerCapture(event.pointerId)

		if (press.gate.read(press.gate.origin) === 'drag') startDrag(press)
	}

	// The release, a cancel, or the loss of the capture ends the press, and the
	// drag keeps the width of its last move. A canceled pointer does not tell
	// where it stopped, so only a release moves the drag first.
	function endPress(event: PointerEvent<HTMLHRElement>) {
		if (!owner.owns(event)) return

		owner.release()

		const press = pressRef.current

		pressRef.current = null

		if (event.type === 'pointerup') press?.drag?.move(event.clientX)

		press?.drag?.end()
	}

	function handlePointerMove(event: PointerEvent<HTMLHRElement>) {
		touch.onPointerMove(event)

		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		// A press that is still a tap moves nothing, and a press that pans the page
		// is not a drag.
		if (!press.drags) {
			const intent = press.gate.read({ x: event.clientX, y: event.clientY })

			if (intent === 'pan') endPress(event)

			if (intent !== 'drag') return

			startDrag(press)
		}

		press.drag?.move(event.clientX)
	}

	// Enter auto-sizes the column to its content, the keyboard twin of the double-click. The
	// splitter owns the other keys of the window splitter (WCAG 4.1.2).
	function handleKeyDown(event: KeyboardEvent<HTMLHRElement>) {
		if (event.key !== 'Enter' || hasBrowserModifier(event)) return

		event.preventDefault()

		autoSize()
	}

	return (
		<Splitter
			ref={holdTouchScroll}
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
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={(event) => {
				touch.onPointerUp(event)

				endPress(event)
			}}
			onPointerCancel={(event) => {
				touch.onPointerCancel()

				endPress(event)
			}}
			onLostPointerCapture={endPress}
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
