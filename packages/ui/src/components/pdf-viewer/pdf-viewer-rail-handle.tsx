'use client'

import { useComposedRefs } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useIntl } from '../../primitives/intl/context'
import { Splitter } from '../../primitives/splitter/splitter'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { k } from '../../recipes/kata/pdf-viewer'
import { clamp } from '../../utilities/clamp'
import { pdfViewerMessages } from './pdf-viewer-messages'
import { PDF_VIEWER_RAIL_PROPERTY, PDF_VIEWER_RAIL_WIDTH } from './pdf-viewer-rail'

const { min, max } = PDF_VIEWER_RAIL_WIDTH

/** How far one arrow press moves the edge, in CSS pixels. */
const STEP = 8

/** How far one PageUp or PageDown press moves the edge, in CSS pixels. */
const PAGE_STEP = 32

/** What a drag measured at its start. @internal */
type Grab = {
	/** Where the pointer went down on the x axis, and the width that it went down on. */
	at: number
	width: number
	/** `1` where a move to the right widens the rail, and `-1` in a right-to-left layout. */
	sign: 1 | -1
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
 * double-click sets the default width again, unless its second press dragged. Escape and the
 * other cancels of a drag set the width of its start again. The press is the
 * press of a one-axis drag ({@link useTouchAxis}). A mouse drags from its press. A finger or a pen
 * drags only when it moves along the x axis past the slop of a tap, so a swipe along the y axis
 * scrolls the page from the handle too, and a tap moves nothing. The rail starts at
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

	// The drag that runs, from its start to its end.
	const grab = useRef<Grab | null>(null)

	const ref = useRef<HTMLHRElement>(null)

	// Whether the last press moved past a tap. The second press of a double-click
	// can drag, and the drag must stay, so a double-click after it resets nothing.
	const dragged = useRef(false)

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

	const { ref: holdRef, ...press } = useTouchAxis({
		orientation: 'horizontal',
		disabled: false,
		// The resize cursor stays on the page for the whole drag, over a tile or the page too.
		cursor: 'col-resize',
		onStart: (point, start) => {
			dragged.current = false

			// A tap moves nothing.
			if (start === 'tap') return false

			grab.current = {
				at: point.x,
				width,
				sign: ref.current !== null && isRtl(ref.current) ? -1 : 1,
			}

			setDragging(true)

			return true
		},
		onMove: ({ x }) => {
			const start = grab.current

			if (start === null) return

			if (Math.abs(x - start.at) > TOUCH_TAP_THRESHOLD) dragged.current = true

			resizeTo(start.width + start.sign * (x - start.at))
		},
		// A cancel sets the width of the start again. The parent holds that width already, so
		// the end gives it nothing.
		onCancel: () => {
			const start = grab.current

			if (start === null) return

			grab.current = null

			setWidth(start.width)

			setDragging(false)
		},
		// The release ends the press. Only a drag gives its width to the parent.
		onEnd: () => {
			if (grab.current === null) return

			grab.current = null

			onWidthCommit(width)

			setDragging(false)
		},
	})

	// A finger that drags the handle holds the page still.
	const setRef = useComposedRefs(ref, holdRef)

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
			{...press}
			onDoubleClick={() => {
				if (!dragged.current) resizeTo(PDF_VIEWER_RAIL_WIDTH.default)
			}}
			step={STEP}
			pageStep={PAGE_STEP}
			onValueChange={resizeTo}
		/>
	)
}
