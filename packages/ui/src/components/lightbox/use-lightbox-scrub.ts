'use client'

import type { PointerEvent, RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import type { AxisGate } from '../../primitives/touch/touch-axis-intent'
import { createAxisGate } from '../../primitives/touch/touch-axis-intent'
import { clamp } from '../../utilities/clamp'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { claimEscape } from '../../utilities/layer-stack'
import { isPrimaryPress } from '../../utilities/primary-press'
import { SWIPE_THRESHOLD } from './lightbox-utilities'

/** Options for {@link useLightboxScrub}. @internal */
export type LightboxScrubOptions = {
	/** Shows the photo at a place in the photos, at once. */
	onScrub: (index: number) => void
	/** Called when a scrub ends. */
	onEnd: () => void
}

/** The scrub that a {@link useLightboxScrub} gives. @internal */
export type LightboxScrub = {
	/** Whether a scrub runs now. The row holds its scroll while it does. */
	active: () => boolean
	/** The pointer handlers of the row. */
	handlers: {
		onPointerDown: (event: PointerEvent<HTMLElement>) => void
		onPointerMove: (event: PointerEvent<HTMLElement>) => void
		onPointerUp: (event: PointerEvent<HTMLElement>) => void
		onPointerCancel: (event: PointerEvent<HTMLElement>) => void
		onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void
	}
}

/** A press on the row of thumbnails, from the first contact to the lift. */
type ScrubPress = {
	id: number
	/**
	 * The one-axis gate of a finger or a pen (`createAxisGate`). A mouse does not
	 * pan, so the touch rule does not hold its press, and it has no gate.
	 */
	gate: AxisGate | null
	x: number
	y: number
	/**
	 * The center of each thumbnail on the line, in px from the start of the
	 * content of the row, and the start and the end of the box of the row, in
	 * client px. The scrub reads them once, when it starts. A scroll of the row
	 * moves the content and not the box, so the centers stay true through a
	 * scroll that runs, such as the one of the last scrub or of a wheel. `null`
	 * until the press drags along the line.
	 */
	layout: { centers: number[]; start: number; end: number } | null
	/** The place of the thumbnail that the scrub showed last. */
	shown: number
	/** Releases the claim of Escape and the context-menu listener of a scrub that runs. */
	release?: () => void
}

/** The place of the center in `centers` nearest to `x`. */
function nearest(centers: readonly number[], x: number): number {
	let best = -1

	let distance = Number.POSITIVE_INFINITY

	for (const [place, center] of centers.entries()) {
		const next = Math.abs(center - x)

		if (next < distance) {
			best = place

			distance = next
		}
	}

	return best
}

/**
 * Lets a press scrub the row of thumbnails of a lightbox: a press that drags
 * along the line shows the photo of each thumbnail that the pointer comes to,
 * at once. The thumbnail is the one nearest to the pointer along the line.
 * A pointer past the end of the row stays at that end, so the scrub shows only
 * a thumbnail that the reader can see. A press that does not travel stays the
 * press of its thumbnail.
 *
 * A finger or a pen follows the one-axis touch rule. The row keeps the pans
 * along the block axis (`hannou.drag.horizontal`), and the press starts a
 * scrub only when its gate (`createAxisGate`) gives a drag along the line,
 * past the slop of a tap, so that the browser decides first. A finger that
 * moves more across the line pans, so the press ends. A pen that moves across
 * the line keeps its wait. A mouse does not pan, so its press scrubs past the
 * threshold of a swipe in any direction.
 *
 * The scrub reads the layout of the row once, when it starts, and the row does
 * not scroll to the current thumbnail while it runs. A thumbnail thus stays
 * under the pointer while its photo shows. A scroll that still runs, or a
 * wheel, can move the row, and the scrub reads that scroll on each move. When the scrub ends, `onEnd` can scroll the row to the current
 * thumbnail.
 *
 * Once the scrub starts, the row captures its pointer, so the scrub follows
 * the pointer off the row, and the lift is not the click of a thumbnail. A
 * press ends at its lift, at a cancel, at a loss of the capture, and at a move
 * with no button down. Escape, and the context menu of a mouse, end a scrub at
 * the photo that it showed last, and the claim of Escape keeps the lightbox open
 * ({@link claimEscape}). The page holds the cursor of a thumbnail while the
 * scrub runs.
 *
 * @internal
 */
export function useLightboxScrub(
	rowRef: RefObject<HTMLElement | null>,
	{ onScrub, onEnd }: LightboxScrubOptions,
): LightboxScrub {
	const press = useRef<ScrubPress | null>(null)

	// A row that leaves the page during a scrub releases its claim of Escape.
	useLayoutEffect(() => () => press.current?.release?.(), [])

	// The pointer keeps the cursor of a thumbnail while it scrubs off the row.
	const cursor = useDragCursorHold('pointer')

	const end = (pointerId: number) => {
		const current = press.current

		if (current?.id !== pointerId) return

		press.current = null

		current.release?.()

		cursor.end()

		if (current.layout) onEnd()
	}

	// Escape and the context menu of a mouse end the scrub at the photo that it
	// showed last, as they end a press of `useTouchAxis`. The claim keeps the
	// Escape press from the dialog of the lightbox.
	const claimEnds = (current: ScrubPress, view: Window) => {
		const cancel = () => end(current.id)

		if (current.gate === null) view.addEventListener('contextmenu', cancel, true)

		const releaseEscape = claimEscape({ view, onEscape: cancel })

		current.release = () => {
			view.removeEventListener('contextmenu', cancel, true)

			releaseEscape()
		}
	}

	// Reads the layout and captures the pointer once the press drags along the
	// line. It returns `false` until then.
	const begin = (current: ScrubPress, event: PointerEvent<HTMLElement>): boolean => {
		const row = rowRef.current

		if (!row) return false

		const to = { x: event.clientX, y: event.clientY }

		if (current.gate === null) {
			if (Math.hypot(to.x - current.x, to.y - current.y) < SWIPE_THRESHOLD) return false
		} else {
			const intent = current.gate.read(to)

			if (intent === 'pan') end(current.id)

			if (intent !== 'drag') return false
		}

		const box = row.getBoundingClientRect()

		current.layout = {
			centers: [...row.children].map((child) => {
				const rect = child.getBoundingClientRect()

				return rect.left + rect.width / 2 - box.left + row.scrollLeft
			}),
			start: box.left,
			end: box.right,
		}

		event.currentTarget.setPointerCapture(event.pointerId)

		cursor.start()

		claimEnds(current, row.ownerDocument.defaultView ?? window)

		return true
	}

	// Shows the photo of the thumbnail nearest to the pointer at the client `x`,
	// once for each thumbnail that the pointer comes to. The point maps into the
	// content of the row through its scroll now.
	const scrubTo = (current: ScrubPress, x: number) => {
		const { layout } = current

		const row = rowRef.current

		if (!layout || !row) return

		const place = nearest(
			layout.centers,
			clamp(x, layout.start, layout.end) - layout.start + row.scrollLeft,
		)

		if (place < 0 || place === current.shown) return

		current.shown = place

		onScrub(place)
	}

	// It reads only the ref, so it stays one function.
	const active = useCallback(() => press.current?.layout != null, [])

	return {
		active,
		handlers: {
			onPointerDown: (event) => {
				if (press.current || !isPrimaryPress(event)) return

				holdTextSelection(event)

				press.current = {
					id: event.pointerId,
					gate: event.pointerType === 'mouse' ? null : createAxisGate(event, 'horizontal'),
					x: event.clientX,
					y: event.clientY,
					layout: null,
					shown: -1,
				}
			},
			onPointerMove: (event) => {
				const current = press.current

				if (current?.id !== event.pointerId) return

				// The row did not get the lift, such as a release off the row before
				// the scrub captured the pointer.
				if (event.buttons === 0) {
					end(event.pointerId)

					return
				}

				if (current.layout || begin(current, event)) scrubTo(current, event.clientX)
			},
			onPointerUp: (event) => end(event.pointerId),
			onPointerCancel: (event) => end(event.pointerId),
			onLostPointerCapture: (event) => {
				// The capture of a touch moves from the thumbnail under the finger to
				// the row when the scrub starts. That loss is not the end of the press.
				if (event.target === event.currentTarget) end(event.pointerId)
			},
		},
	}
}
