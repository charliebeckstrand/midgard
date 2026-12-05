import { ROOT_FOCUS_HALO_CLASS } from '../../core/focus/root'
import { rovesBetween } from '../../hooks/a11y/roving-root'
import { k } from '../../recipes/kata/mark'
import { closestFloatingPortal } from '../../utilities/floating-portal-registry'
import { FORCED_COLORS_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import {
	type Box,
	isEmpty,
	type MarkCorners,
	type MarkMotion,
	measureCorners,
	runTravel,
	sameBox,
	type TravelFrame,
	type TravelMotion,
	travelMotion,
} from './mark-springs'

/** The width in px of each `sen.focus` ring, and of the ring that travels. */
const RING_WIDTH = 2

/**
 * The custom property that a `sen.focus` shape sets on the element that paints
 * its ring, while the ring shows: the offset of the ring from the edge of the
 * box, as the `outline-offset` of an outline of `RING_WIDTH`. It is `2px` for
 * a ring outside the box and `-2px` for a ring inside it. The stylesheet
 * registers it with no inheritance, so only the painter has it.
 */
const OFFSET_PROPERTY = '--focus-offset'

/** A ring that shows: the element that paints it, and how far its box grows past the box of that element. */
type Ring = { painter: HTMLElement; grow: number }

/** A size in px. */
type Size = { width: number; height: number }

/**
 * The ring that travels: the element of the ring, the ring that it goes to and
 * the size of its box, and its last frame.
 */
type Travel = { element: HTMLElement; to: Ring; size: Size; frame: TravelFrame; stop: () => void }

/** Where a travel starts: the frame, and the size at rest of the ring that it leaves, the base of the stretch limit. */
type Start = { frame: TravelFrame; rest: Size }

/**
 * The state of the focus mark of one document: the ring that shows at rest,
 * the travel, if one runs, the element that has the focus, and whether the
 * last input of the reader was a key that roves. Such a key is a key press
 * that is not Tab and does not repeat. A press of a pointer is not such a key.
 *
 * @internal
 */
export type MarkFocusState = {
	ring: Ring | null
	travel: Travel | null
	focus: Element | null
	roving: boolean
}

/** The offset in px that the painter of a ring gives, or `null` when `el` paints no ring. */
function ringOffset(el: Element): number | null {
	const value = getComputedStyle(el).getPropertyValue(OFFSET_PROPERTY).trim()

	if (value === '') return null

	const offset = Number.parseFloat(value)

	return Number.isFinite(offset) ? offset : null
}

/**
 * The ring of the keyboard focus on `target`: the nearest element from the
 * target up that paints a `sen.focus` ring, or `null`. The painter is the
 * target, or the box that draws the ring of its control, such as a row.
 */
function findRing(target: Element): Ring | null {
	for (
		let el: Element | null = target;
		el !== null && el !== document.body;
		el = el.parentElement
	) {
		const offset = ringOffset(el)

		if (offset !== null && el instanceof HTMLElement)
			return { painter: el, grow: offset + RING_WIDTH }
	}

	return null
}

/** The outer box of `ring` on the screen. */
function ringBox({ painter, grow }: Ring): Box {
	const rect = painter.getBoundingClientRect()

	return {
		left: rect.left - grow,
		top: rect.top - grow,
		width: rect.width + 2 * grow,
		height: rect.height + 2 * grow,
	}
}

/**
 * The outer corners of `ring`. An outline follows the radius of its box, grown
 * by its offset, and a square box keeps a square ring.
 */
function ringCorners({ painter, grow }: Ring): MarkCorners {
	const rect = painter.getBoundingClientRect()

	const corners = measureCorners(painter, rect)

	const outer = (radius: number) => (radius > 0 ? Math.max(radius + grow, 0) : 0)

	return [outer(corners[0]), outer(corners[1]), outer(corners[2]), outer(corners[3])]
}

/** Whether `box` shows in the viewport. */
function inViewport(box: Box): boolean {
	return (
		box.left + box.width > 0 &&
		box.top + box.height > 0 &&
		box.left < window.innerWidth &&
		box.top < window.innerHeight
	)
}

/** How far the center of the ring moves from `from` to `to`. */
function reach(from: Box, to: Box): number {
	return Math.hypot(
		to.left + to.width / 2 - from.left - from.width / 2,
		to.top + to.height / 2 - from.top - from.height / 2,
	)
}

/** Paints `frame` on the element of the ring. */
function paintRing(element: HTMLElement, { box, corners }: TravelFrame): void {
	element.style.left = `${box.left}px`

	element.style.top = `${box.top}px`

	element.style.width = `${box.width}px`

	element.style.height = `${box.height}px`

	element.style.borderRadius = corners.map((corner) => `${corner}px`).join(' ')
}

/**
 * Puts each turn of the hue of a ring on `element` or in it in phase with the
 * document. With the `halo` Focus setting, the `focus-hue` utility turns the
 * hue of each ring (`core/focus/base.ts`). Each turn starts when its ring
 * shows, so two rings, or one ring before and after a move, would have two
 * hues. A turn that starts at the start of the document timeline has the
 * phase of each other turn, so the hue does not jump.
 *
 * `useMarkFocus` calls it for each turn that starts (`animationstart`), and
 * the travel calls it at once for the ring that travels and for the ring at
 * its end, because the event comes one frame after the ring shows.
 */
export function alignHue(element: Element): void {
	if (!element.ownerDocument.documentElement.classList.contains(ROOT_FOCUS_HALO_CLASS)) return

	for (const animation of element.getAnimations({ subtree: true })) {
		if (
			'animationName' in animation &&
			animation.animationName === 'focus-hue' &&
			animation.startTime !== 0
		) {
			animation.startTime = 0
		}
	}
}

/** Ends the travel of `state`: the ring that travels goes, and the CSS ring of its end shows. */
function endTravel(state: MarkFocusState): void {
	const { travel } = state

	if (travel === null) return

	state.travel = null

	travel.stop()

	travel.element.remove()

	delete travel.to.painter.dataset.focusArriving
}

/**
 * Where the ring of `prev` starts a travel to `next`, or `null` when the ring
 * snaps: when a travel already runs, its last frame, and else the ring of the
 * last focus where its painter sits now. A painter that is gone, hidden, out
 * of view, or in another layer, such as a dialog over the page, gives no
 * start.
 */
function travelStart(state: MarkFocusState, next: Ring): Start | null {
	const layer = closestFloatingPortal(next.painter)

	if (state.travel !== null) {
		if (closestFloatingPortal(state.travel.to.painter) !== layer) return null

		return { frame: state.travel.frame, rest: state.travel.size }
	}

	const prev = state.ring

	if (prev === null || prev.painter === next.painter || !prev.painter.isConnected) return null

	if (closestFloatingPortal(prev.painter) !== layer) return null

	const box = ringBox(prev)

	if (isEmpty(box) || !inViewport(box)) return null

	return {
		frame: { box, corners: ringCorners(prev) },
		rest: { width: box.width, height: box.height },
	}
}

/**
 * Starts the travel of the focus ring to `next`, from the ring of the last
 * keyboard focus. The CSS ring of `next` stays clear while the ring travels
 * (`data-focus-arriving`), so one ring shows at each moment. The travel ends
 * when its spring stops, or at once when the painter of `next` moves, so the
 * ring never follows a scroll, a resize, or a shift of the layout.
 */
function travelRing(
	state: MarkFocusState,
	next: Ring,
	{ frame: from, rest }: Start,
	motion: TravelMotion,
): void {
	const to = ringBox(next)

	const toRect = next.painter.getBoundingClientRect()

	if (sameBox(from.box, to) || reach(from.box, to) > window.innerHeight) {
		endTravel(state)

		return
	}

	const element = state.travel?.element ?? document.createElement('span')

	endTravel(state)

	element.className = k().focus

	element.setAttribute('aria-hidden', 'true')

	element.dataset.slot = 'focus-mark'

	// The ring has the top rung of the stacking order, so it paints over the
	// surface of its element, such as a dialog.
	document.body.append(element)

	alignHue(element)

	next.painter.dataset.focusArriving = ''

	const travel: Travel = {
		element,
		to: next,
		size: { width: to.width, height: to.height },
		frame: from,
		stop: () => {},
	}

	state.travel = travel

	const stop = runTravel(
		{ from: from.box, to, rest, corners: from.corners, toCorners: ringCorners(next), motion },
		(frame) => {
			if (state.travel !== travel) return

			if (!sameBox(next.painter.getBoundingClientRect(), toRect)) {
				endTravel(state)

				return
			}

			travel.frame = frame

			paintRing(element, frame)
		},
		() => {
			if (state.travel === travel) endTravel(state)
		},
	)

	if (state.travel === travel) travel.stop = stop
	else stop()
}

/**
 * Moves the focus ring to `target`, which took the focus. The ring travels
 * from the ring of the last keyboard focus when each of these holds:
 *
 * - A key that roves moved the focus: a key press that is not Tab and does
 *   not repeat, such as an arrow, or a script after such a key. A Tab, a held
 *   key, and a press of a pointer do not rove. A text field shows its ring
 *   after a click too, but a click is not a move of the keyboard focus.
 * - The last focus and `target` are in one roving widget (`rovesBetween`),
 *   such as two tabs of a tab list. Thus a move into a widget, out of it, or
 *   between two controls of a page does not travel.
 * - The target shows a ring that gives its offset: a `sen.focus` ring, or the
 *   ring of a field frame.
 * - The Mark motion (`motion`) is not `'none'`, and the platform does not
 *   force its colors. With `'reduced'`, the ring glides with no stretch.
 * - The last ring still shows on the screen, in the same layer as the target.
 * - The ring moves less than the height of the viewport, so a jump, such as a
 *   skip link, does not draw a streak across the page.
 *
 * Else the CSS ring of the target shows at once.
 *
 * @internal
 */
export function moveFocusMark(state: MarkFocusState, target: Element, motion: MarkMotion): void {
	const last = state.focus

	state.focus = target

	const next = findRing(target)

	const roves = state.roving && last !== null && rovesBetween(last, target)

	const way =
		motion === 'none' || !roves || matchesMediaQuery(FORCED_COLORS_QUERY)
			? null
			: travelMotion(motion)

	const from = next !== null && way !== null ? travelStart(state, next) : null

	state.ring = next

	if (next !== null) alignHue(next.painter)

	if (next === null || from === null || way === null) {
		endTravel(state)

		return
	}

	travelRing(state, next, from, way)
}

/**
 * Clears the focus ring when the focus leaves the document or goes to no
 * element. The next keyboard focus then shows its ring with no travel.
 *
 * @internal
 */
export function clearFocusMark(state: MarkFocusState): void {
	state.ring = null

	state.focus = null

	endTravel(state)
}
