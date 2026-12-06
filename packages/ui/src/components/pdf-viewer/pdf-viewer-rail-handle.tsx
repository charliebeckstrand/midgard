'use client'

import { useComposedRefs } from 'motion/react'
import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursor } from '../../hooks/use-drag-cursor'
import { useIntl } from '../../primitives/intl/context'
import { Splitter } from '../../primitives/splitter/splitter'
import {
	type AxisGate,
	createAxisGate,
	holdTouchScroll,
} from '../../primitives/touch/touch-axis-intent'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { k } from '../../recipes/kata/pdf-viewer'
import { clamp } from '../../utilities/clamp'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'
import { pdfViewerMessages } from './pdf-viewer-messages'
import { PDF_VIEWER_RAIL_PROPERTY, PDF_VIEWER_RAIL_WIDTH } from './pdf-viewer-rail'

const { min, max } = PDF_VIEWER_RAIL_WIDTH

/** How far one arrow press moves the edge, in CSS pixels. */
const STEP = 8

/** How far one PageUp or PageDown press moves the edge, in CSS pixels. */
const PAGE_STEP = 32

/** What a press measured at its start. @internal */
type Grab = {
	/** Where the pointer went down on the x axis, and the width that it went down on. */
	at: number
	width: number
	/** `1` where a move to the right widens the rail, and `-1` in a right-to-left layout. */
	sign: 1 | -1
	/** The intent of the press. A finger or a pen drags only when it moves along the x axis. */
	gate: AxisGate
	/** Whether the press drags. */
	drags: boolean
}

/** Props for {@link PdfViewerRailHandle}. @internal */
type PdfViewerRailHandleProps = {
	/** The id of the rail, which the splitter names in `aria-controls`. */
	controls: string
	/** The width that the handle starts at, in CSS pixels. */
	defaultWidth: number
	/**
	 * Receives each width that a key, a double-click, or the end of a drag sets. The parent
	 * keeps it for the next handle, because the handle unmounts while the thumbnails are a
	 * Sheet.
	 */
	onWidthCommit: (width: number) => void
}

/**
 * The resize handle of the thumbnail rail: a {@link Splitter} on the end edge of the rail. It
 * is a child of the rail, and it sizes its parent.
 *
 * A drag moves the edge. The arrow keys step the width by 8px. Shift+arrow, PageUp, and PageDown
 * step it by 32px, and Home and End set the bounds of {@link PDF_VIEWER_RAIL_WIDTH}. A
 * double-click sets the default width again, unless its second press dragged. A mouse drags from
 * its press. A finger or a pen drags only when it moves along the x axis past the slop of a tap,
 * so a swipe along the y axis scrolls the page from the handle too. The rail starts at
 * the inline start, so in a right-to-left layout the drag and the horizontal arrows mirror:
 * ArrowLeft and a move to the left widen the rail. The {@link Splitter} owns the keys.
 *
 * @remarks The handle holds the width, and writes it on the rail as the custom property
 * `--pdf-viewer-rail`. Thus a drag renders only the handle, and not the tiles of the rail, which
 * a long document has many of. The handle gives the width to its parent at the end of a drag,
 * and at each key and double-click. The parent gives it back as `defaultWidth` to the next
 * handle. Thus the width stays when the rail collapses and opens again, and when the
 * thumbnails become a Sheet and then a rail again.
 *
 * The handle is in the rail, which moves focus between its tiles with the arrow keys, Home, and
 * End. The roving focus of the rail acts only on a key from a tile, so a key on the handle
 * resizes and does not move focus.
 * @internal
 */
export function PdfViewerRailHandle({
	controls,
	defaultWidth,
	onWidthCommit,
}: PdfViewerRailHandleProps) {
	const intl = useIntl()

	const [width, setWidth] = useState(defaultWidth)

	const [dragging, setDragging] = useState(false)

	const grab = useRef<Grab | null>(null)

	// The pointer that the drag follows. A second press, such as a resting palm under a pen,
	// cannot start the drag again or take it.
	const [press] = useState(createPressOwner)

	const ref = useRef<HTMLHRElement>(null)

	// A finger that drags the handle holds the page still.
	const setRef = useComposedRefs(ref, holdTouchScroll)

	// Whether the last press moved past a tap. The second press of a double-click
	// can drag, and the drag must stay, so a double-click after it resets nothing.
	const dragged = useRef(false)

	// The resize cursor stays on the page for the whole drag, over a tile or the page too.
	useDragCursor(dragging, 'col-resize')

	// Before the paint, so the rail never shows a width that the handle does not report. The
	// handle reads the rail through its own node: React attaches the ref of a parent after the
	// layout effects of its children, so a ref of the rail is still empty at the first commit.
	useLayoutEffect(() => {
		ref.current?.parentElement?.style.setProperty(PDF_VIEWER_RAIL_PROPERTY, `${width}px`)
	}, [width])

	function resizeTo(next: number) {
		const clamped = clamp(Math.round(next), min, max)

		setWidth(clamped)

		// A drag gives the width to the parent at its end, so a move renders only the handle.
		if (grab.current === null) onWidthCommit(clamped)
	}

	function handlePointerDown(event: PointerEvent<HTMLHRElement>) {
		// Only a plain primary press starts a drag, and only while no pointer drags. A
		// context-menu gesture falls through.
		if (!press.claim(event)) return

		holdTextSelection(event)

		event.preventDefault()

		dragged.current = false

		const gate = createAxisGate(event, 'horizontal')

		const drags = gate.read(gate.origin) === 'drag'

		grab.current = {
			at: event.clientX,
			width,
			sign: isRtl(event.currentTarget) ? -1 : 1,
			gate,
			drags,
		}

		// Capture holds the handle as the pointer target for the whole press, so the moves
		// and the release come here, and the tiles under the pointer show no hover. It starts
		// at the press, also while the gate waits: a pen has no implicit capture, and a pen
		// that leaves the thin handle first would send its release to another element.
		event.currentTarget.setPointerCapture(event.pointerId)

		if (drags) setDragging(true)
	}

	// The release, a cancel, or the loss of the capture ends the press. Only a drag gives its width
	// to the parent.
	function endPress(event: PointerEvent<HTMLHRElement>) {
		const start = grab.current

		if (start === null || !press.owns(event)) return

		press.release()

		grab.current = null

		if (!start.drags) return

		onWidthCommit(width)

		setDragging(false)
	}

	function handlePointerMove(event: PointerEvent<HTMLHRElement>) {
		const start = grab.current

		if (start === null || !press.owns(event)) return

		// A press that is still a tap moves nothing, and a press that pans the page is not a drag.
		if (!start.drags) {
			const intent = start.gate.read({ x: event.clientX, y: event.clientY })

			if (intent === 'pan') endPress(event)

			if (intent !== 'drag') return

			start.drags = true

			setDragging(true)
		}

		if (Math.abs(event.clientX - start.at) > TOUCH_TAP_THRESHOLD) dragged.current = true

		resizeTo(start.width + start.sign * (event.clientX - start.at))
	}

	return (
		<Splitter
			ref={setRef}
			data-slot="pdf-viewer-rail-handle"
			data-dragging={dataAttr(dragging)}
			label={intl.formatMessage(pdfViewerMessages.resizeThumbnails)}
			orientation="vertical"
			value={width}
			valueText={intl.formatMessage(pdfViewerMessages.railWidth, { width })}
			min={min}
			max={max}
			controls={controls}
			className={k().sidebar.handle}
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={endPress}
			onPointerCancel={endPress}
			onLostPointerCapture={endPress}
			onDoubleClick={() => {
				if (!dragged.current) resizeTo(PDF_VIEWER_RAIL_WIDTH.default)
			}}
			step={STEP}
			pageStep={PAGE_STEP}
			onValueChange={resizeTo}
		/>
	)
}
