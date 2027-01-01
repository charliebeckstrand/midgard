'use client'

import type { ValueAnimationTransition } from 'motion'
import type { RefCallback } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { MotionHeightHost } from '../primitives/motion/context'
import type { NumberAnimation } from '../utilities/animate-number'
import type { BorderBox } from '../utilities/measure-box'
import { measureBox } from '../utilities/measure-box'
import { travelHeight } from './travel-height'
import type { PanelCeiling } from './use-panel-resize'
import { dockExtent } from './use-panel-resize'
import { usePrefersReducedMotionReader } from './use-prefers-reduced-motion'

/**
 * One rule, for every comparison below: two readings within a pixel of each
 * other are the same reading.
 *
 * Layout answers in fractions, and each comparison asks whether something is
 * so: the window resized, the content changed, the panel reached its ceiling, the
 * ceiling went up. Read exactly, a fraction of a pixel answers yes to each.
 */
const SUBPIXEL = 1

/**
 * The value of `data-full` that the fit writes. A panel with a fixed height
 * renders the attribute with no value. The fit thus takes off only its own mark
 * when it stands down, and not the mark that the same commit rendered.
 */
const FIT_FULL = 'fit'

/**
 * Writes or removes the mark of the fit. A mark that a fixed height rendered
 * stays as it is: the observer can deliver after the commit that ends the fit
 * and before the effect that stops it.
 */
function markFull(panel: HTMLElement, full: boolean) {
	if (full) {
		if (!panel.hasAttribute('data-full')) panel.setAttribute('data-full', FIT_FULL)
	} else if (panel.getAttribute('data-full') === FIT_FULL) {
		panel.removeAttribute('data-full')
	}
}

/**
 * The height that the travel of a panel to `next` starts from. The panel takes
 * `next` in one step when that is its height now.
 *
 * A width change is the window being resized, and the height that comes with it
 * is layout reflowing rather than content changing. Starting from the arrived
 * height leaves nowhere to travel: a panel that eased after a window edge would
 * trail the one the reader is holding.
 *
 * Measured against {@link SUBPIXEL} rather than exactly, because an exact
 * comparison reads layout's own fractions as a resize, and the panel then arrives
 * at its new height with no travel at all, for no reason a reader could see.
 *
 * A ceiling that goes up takes along the panel that stood at it, as when the box
 * of a Dialog travels back from the keyboard. The box moves the panel then, and
 * not the content, so the panel follows the box.
 *
 * A panel is never drawn above its ceiling, so the travel starts there at the
 * highest. A ceiling that comes down, as when the keyboard covers the box of a
 * Dialog, already took the panel with it. A travel from the old height would show
 * nothing, and its pin would hold the panel when the ceiling goes back up.
 *
 * @param rested - The box that the panel last rested at, or `null` before the first one.
 * @param stood - The ceiling that the panel stood at then, or `null` for a panel below it.
 */
function findOrigin(
	rested: BorderBox | null,
	stood: number | null,
	next: BorderBox,
	ceiling: number,
): number {
	if (rested === null || Math.abs(rested.inline - next.inline) >= SUBPIXEL) return next.block

	if (stood !== null && ceiling - stood >= SUBPIXEL) return next.block

	return Math.min(rested.block, ceiling)
}

/** What {@link usePanelFit} needs. @internal */
export type PanelFitOptions = {
	/**
	 * Whether the panel takes its height from what it holds.
	 *
	 * A panel whose variant fixes the height needs none of this: two lengths
	 * interpolate, so CSS already travels between them.
	 */
	enabled: boolean
	/**
	 * Whether a drag holds the panel's height.
	 *
	 * A dragged height is the reader's answer to how much of the screen the panel
	 * gets. It beats the content's until the panel closes. This therefore stands
	 * the whole measurement down, rather than racing it for the same property. The
	 * number itself is the gesture's; only whether there is one reaches here.
	 */
	dragged: boolean
	/** Where the panel stops. Shared with the gesture, so the two agree. */
	getCeiling: PanelCeiling
	/** The travel between two content heights. The panel's kata states it. */
	transition: ValueAnimationTransition<number>
}

/**
 * Growing and shrinking a content-sized panel into what it now holds.
 *
 * The counterpart to `usePanelResize`: that one is the height the reader sets,
 * this one the height the content asks for. Both write the panel's height, so
 * only one of them can be live: a drag stands this down.
 *
 * The panel carries `data-full` while its content asks for more room than it
 * has, so it stands at its ceiling. Style it to square a corner that now meets
 * the screen edge. Stamped rather than reported back, because it is a
 * measurement the component never holds. State would re-render the panel's whole
 * subtree on every crossing, and square the corner a frame after it arrived.
 *
 * The resting height stays CSS's. The panel carries no inline height between
 * travels. The cap its variant sets is what bounds it, and nothing here has to
 * restate a `dvh`. See {@link travelHeight}, which is where the travel itself
 * lives, and which hands the box back on arrival.
 *
 * That leaves the observer reading the *arrived* height, since layout has
 * already reflowed by the time it fires. The origin is therefore the last height
 * the panel rested at, rather than the one it reports.
 *
 * The crossfading panel stack runs the same travel over its children, because a
 * container at `height: auto` cannot see its own content change. A drawer's own
 * box is the measurement instead: capped, it stops moving exactly where it
 * must.
 *
 * Content can also change during a travel, as the results of a search do while
 * the reader types. The pin hides that from the observer of the box, so the
 * panel watches the content itself for the length of the travel. When the
 * content asks for another height, the panel turns to it from where it is.
 *
 * Content that moves its own height, such as a Collapse that opens, tells the
 * panel through the returned host. The panel then follows that motion frame by
 * frame and starts no travel of its own. A travel would chase the motion. It
 * pins the box to a height the content passes on the next frame, and arrives
 * only to find the content moved again. A travel that is already under way when
 * the motion starts still runs, and its arrival is a change in one step like
 * any other.
 *
 * @returns A callback ref to attach to the panel, beside the gesture's own, and
 * the host to provide to the content of the panel.
 * @internal
 */
export function usePanelFit({ enabled, dragged, getCeiling, transition }: PanelFitOptions): {
	ref: RefCallback<HTMLDivElement>
	host: MotionHeightHost
} {
	// The panel as state rather than a ref, for the reason the gesture holds it
	// that way: it is portaled and mounts on a later commit than the one that
	// opens the drawer, so an effect keyed on anything else runs with nothing to
	// observe. The setter is the ref callback.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	// Imperative motion runs outside any `MotionConfig`, so the preference is read
	// here rather than inherited (WCAG 2.3.3). The panel still resizes; it just
	// arrives rather than travels.
	const readReducedMotion = usePrefersReducedMotionReader()

	// Whether the last run on this panel found a drag that held the height.
	const held = useRef(false)

	// The number of motions of the content that run now, and what the panel does
	// when the last one lands.
	const moves = useRef(0)

	const onRest = useRef<(() => void) | null>(null)

	// One host for the life of the panel, so the content under it does not render
	// again for a new context value.
	const [host] = useState<MotionHeightHost>(() => ({
		move: () => {
			moves.current += 1

			let ended = false

			return () => {
				if (ended) return

				ended = true

				moves.current -= 1

				if (moves.current === 0) onRest.current?.()
			}
		},
	}))

	useEffect(() => {
		if (panel === null) return

		// A drag owns the height while it holds one, and the render that starts the
		// gesture has already written it by the time this runs.
		if (dragged) {
			held.current = true

			return
		}

		// The drag lets go when the panel closes. It also lets go when a press with
		// no move, or a canceled pointer, puts back a panel that had no dragged
		// height. After a close, the inline height is the drag's, and the panel
		// slides out at that size, so this run keeps it. After a press, the render
		// that ends the press has already taken the inline height off.
		const released = held.current

		held.current = false

		// An inline height on a panel no drag holds is a pin this hook left behind,
		// from a travel something interrupted: the variant changing under the
		// panel, or the reader's motion preference. Clearing it hands the box back
		// to layout, which is where every measurement below starts.
		if (!released) panel.style.removeProperty('height')

		if (!enabled) return

		// The box the panel last rested at, and `null` until it has rested at one.
		// The observer delivers once for a newly observed element, and that first
		// reading has no width to match, which is the case below that adopts a size
		// rather than traveling to it, and so is also how the baseline is taken.
		let rested: BorderBox | null = null

		// The ceiling that the panel stood at on the last reading, or `null` for a
		// panel below its ceiling.
		let stood: number | null = null

		let travel: NumberAnimation | null = null

		// Whether the next delivery is the re-read on the arrival of a travel.
		let arriving = false

		// A content motion lands after the frame that writes its last height, and
		// before the observer delivers that frame. The panel takes the arrived box as
		// its rest, so the delivery finds no change to travel. A travel under way
		// reads the box itself on arrival.
		onRest.current = () => {
			if (travel === null) rested = measureBox(panel)
		}

		const readCeiling = () => getCeiling(panel, dockExtent(panel, 'height'))

		/** Rests the panel at `next` under `ceiling`. */
		const rest = (next: BorderBox, ceiling: number) => {
			rested = next

			stood = next.block >= ceiling - SUBPIXEL ? ceiling : null

			markFull(panel, stood !== null)
		}

		const observer = new ResizeObserver(([entry]) => {
			const next = measureBox(panel, entry?.borderBoxSize?.[0])

			const ceiling = readCeiling()

			const settling = arriving

			arriving = false

			const from = findOrigin(rested, stood, next, ceiling)

			rest(next, ceiling)

			if (Math.abs(from - next.block) < SUBPIXEL || readReducedMotion()) return

			// The content moves its own height on each frame, so the box already
			// follows it, and a travel would chase it.
			if (moves.current > 0 && !settling) return

			// Off observation for the length of the travel. Every frame writes the
			// height of the box being watched, and an observer answering its own
			// writes is the loop the browser reports as undelivered notifications.
			observer.unobserve(panel)

			content.observe(panel, {
				attributes: true,
				characterData: true,
				childList: true,
				subtree: true,
			})

			start(from, next.block)
		})

		/** Starts a travel of the panel from `from` to `to`, at `velocity` pixels per second. */
		const start = (from: number, to: number, velocity = 0) => {
			travel = travelHeight(panel, from, to, { ...transition, velocity }, () => {
				// Dropped on arrival, so an arrived travel holds neither its own frames
				// nor the closures that captured this panel and observer.
				travel = null

				content.disconnect()

				// The ceiling can go up under the pin, which held the panel, so the panel
				// travels to it from here.
				stood = null

				// Delivers the box once by itself, which is the re-read a travel needs:
				// a height can change with no change of the document, as when a picture
				// loads, so that height is only knowable from here.
				arriving = true

				observer.observe(panel)
			})
		}

		/** Turns the travel that runs to the height that the content asks for now. */
		const turn = () => {
			// The content moves its own height on each frame, and a turn would chase it.
			if (travel === null || rested === null || moves.current > 0) return

			// Measured, because the style gives back a rounded height. That height would resize
			// the panel, and the change of the content can come from an observer inside it.
			const at = measureBox(panel).block

			// Only a box without its pin has the height of its content. The pin goes
			// back before the paint.
			panel.style.height = ''

			const next = measureBox(panel)

			panel.style.height = `${at}px`

			const more = next.block - rested.block

			if (Math.abs(more) < SUBPIXEL) return

			const velocity = travel.getGeneratorVelocity()

			travel.stop()

			rest(next, readCeiling())

			// The speed of the travel would take the panel past a height that is nearer,
			// or on in the wrong direction. Only a height further on keeps it.
			start(at, next.block, more * velocity > 0 ? velocity : 0)
		}

		const content = new MutationObserver((records) => {
			// The pin of each frame is a change of the panel, and not of its content.
			if (records.some(({ target, type }) => target !== panel || type === 'childList')) turn()
		})

		observer.observe(panel)

		// The box that the panel docks in can grow away from a panel that keeps its
		// height, so the ceiling is read again then too. A travel reads it on arrival.
		const dock = new ResizeObserver(() => {
			if (rested !== null && travel === null) rest(rested, readCeiling())
		})

		if (panel.offsetParent) dock.observe(panel.offsetParent)

		return () => {
			// Stopping leaves the pin where the last frame put it, which is what a
			// panel handing its height to a drag needs: the render that starts the
			// gesture has already written its own by now, and clearing here would drop
			// the panel to its content mid-gesture.
			travel?.stop()

			content.disconnect()

			observer.disconnect()

			dock.disconnect()

			onRest.current = null

			markFull(panel, false)
		}
	}, [panel, enabled, dragged, getCeiling, transition, readReducedMotion])

	return { ref: setPanel, host }
}
