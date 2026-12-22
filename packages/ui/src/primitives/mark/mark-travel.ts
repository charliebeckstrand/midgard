import { dissolveMark, shownColor } from './mark-dissolve'
import { takeInput } from './mark-input'
import { carriesRing, holdOutline, rideRing } from './mark-ring'
import { splitInk } from './mark-split'
import type { Box, MarkCorners, MarkMotion, TravelFrame } from './mark-springs'
import { isEmpty, measureCorners, runTravel, sameBox } from './mark-springs'

/**
 * What a mark that leaves gives to the next mark of its scope: its item, the
 * box that it painted from the box of that item, its corners, and the color
 * that it showed, for a dissolve.
 *
 * The next mark reads the box of the item again after the commit. Thus a move
 * of the item in the same commit, such as a layout shift or the move of a
 * panel, does not add to the travel.
 *
 * @internal
 */
export type MarkHandoff = {
	/** The mark that left. */
	marker: Element
	/** The element that held the mark: its parent. */
	item: Element
	/** The node after the mark in its item, where the copy of a dissolve goes. */
	next: Node | null
	/** How much of its color the mark showed (`shownColor`), so that a dissolve starts from it. */
	shown: number
	/** The box that the mark painted, from the start corner of its item. */
	offset: Box
	/** The size of the mark at rest, with no travel: the base of the stretch limit. */
	rest: { width: number; height: number }
	corners: MarkCorners
	/** Whether the mark carried the focus ring of its item (`rideRing`). */
	ring: boolean
}

/**
 * The state of a scope: the handoff of each mark that left in the commit that
 * runs, and the id of the scope on the labels that split their ink
 * (`splitInk`). A handoff lasts only for its commit. A scope with no `ink`
 * splits no label.
 *
 * @internal
 */
export type MarkScopeState = { handoffs: MarkHandoff[]; ink?: string }

/** The axis of the travel: `'x'` or `'y'`, or `undefined` for the two axes. @internal */
export type MarkAxis = 'x' | 'y' | undefined

/** The corners that a mark paints while it travels, so that a mark that leaves mid-travel gives them on. */
const travelCorners = new WeakMap<Element, MarkCorners>()

/**
 * Gives the box that `marker` paints to its scope, as it leaves. Call it in the
 * cleanup of the ref of the mark. React calls that cleanup before it removes
 * the element, so the mark still paints. The handoff lasts until the end of the
 * commit, so only a mark that arrives in the same commit travels from it.
 *
 * A mark with no box, such as a mark that a hidden `<Activity>` detaches, gives
 * no handoff.
 *
 * @internal
 */
export function leaveMark(marker: HTMLElement, scope: MarkScopeState): void {
	const item = marker.parentElement

	if (item === null) return

	const painted = marker.getBoundingClientRect()

	if (isEmpty(painted)) return

	const base = item.getBoundingClientRect()

	const handoff: MarkHandoff = {
		marker,
		item,
		next: marker.nextSibling,
		shown: shownColor(marker),
		offset: {
			left: painted.left - base.left,
			top: painted.top - base.top,
			width: painted.width,
			height: painted.height,
		},
		// The layout size of an element leaves out its transform, so a mark that
		// leaves mid-travel gives its size at rest, not its stretch.
		rest: { width: marker.offsetWidth, height: marker.offsetHeight },
		corners: travelCorners.get(marker) ?? measureCorners(marker, painted),
		ring: carriesRing(marker),
	}

	scope.handoffs.push(handoff)

	queueMicrotask(() => {
		scope.handoffs = scope.handoffs.filter((other) => other !== handoff)
	})
}

/** The box that the mark of `handoff` painted, at the place of its item after the commit, or `null`. */
function departure(handoff: MarkHandoff): Box | null {
	if (!handoff.item.isConnected) return null

	const base = handoff.item.getBoundingClientRect()

	if (isEmpty(base)) return null

	const { offset } = handoff

	return {
		left: base.left + offset.left,
		top: base.top + offset.top,
		width: offset.width,
		height: offset.height,
	}
}

/**
 * The group of a travel from `item` to `other`: the nearest element that holds
 * the two items, or the nearest element around it with `data-mark-group`, the
 * root of a host whose controls sit outside the items. `null` when the two
 * items are in two trees.
 */
function markGroup(item: Element, other: Element): Element | null {
	let group: Element | null = item

	while (group !== null && !group.contains(other)) group = group.parentElement

	return group?.closest('[data-mark-group]') ?? group
}

/**
 * Whether the mark that arrives from `handoff` travels on an action of the
 * reader: the last press or key of the reader acted on the group of the two
 * items (`markGroup`, `takeInput`). A mark that takes its own handoff, as
 * under StrictMode, goes on with its travel.
 */
function travelsOnInput(marker: HTMLElement, handoff: MarkHandoff, scope: MarkScopeState): boolean {
	if (handoff.marker === marker) return true

	const group = markGroup(handoff.item, marker)

	return group !== null && takeInput(scope, group)
}

/**
 * Whether two boxes sit on one line of text: the vertical distance of their
 * centers is less than half the height of the shorter box.
 */
function sameLine(a: Box, b: Box): boolean {
	const distance = Math.abs(a.top + a.height / 2 - (b.top + b.height / 2))

	return distance < Math.min(a.height, b.height) / 2
}

/** `from`, with the axis that the travel does not use set to `to`. */
function lockAxis(from: Box, to: Box, axis: MarkAxis): Box {
	if (axis === 'x') return { ...from, top: to.top, height: to.height }

	if (axis === 'y') return { ...from, left: to.left, width: to.width }

	return from
}

/**
 * Starts the travel of `marker` from the mark that left its scope in the same
 * commit. Call it when the ref of the mark attaches. The mark travels only when
 * a mark of its scope left in that commit, so a move of the page, a resize, or
 * an exit never moves it. The last press or key of the reader must also be in
 * the group of the two items (`travelsOnInput`), so a change that the page
 * makes paints the mark at its item with no travel. With the `'none'` motion,
 * the mark paints at its item with no travel. With `'reduced'`, it does not
 * travel: the mark that left dissolves into it (`dissolveMark`).
 * {@link useMarkMotionReader} gives the motion. The travel plays at `speed`
 * (`MarkSpeedContext`). In a scope with `flow`, the mark travels with no input
 * of the reader, and only along a line: a move to another line dissolves. The
 * mark that arrives by a dissolve in a flow shows all of its color at once.
 *
 * @returns A function that stops the travel and puts the mark at rest, or
 * `undefined` when the mark does not travel.
 * @internal
 */
export function arriveMark(
	marker: HTMLElement,
	scope: MarkScopeState,
	{ axis, flow }: { axis: MarkAxis; flow: boolean },
	motion: MarkMotion,
	speed: number,
): (() => void) | undefined {
	// A mark that left the tree gives the handoff. The ref of a mark also
	// detaches when a hidden `<Activity>` keeps the mark, or when its scope
	// changes, but that mark is still in the document and did not leave.
	// StrictMode detaches and attaches the ref of a new mark again in the same
	// commit, so the mark takes its own handoff and goes on from the box that
	// it painted.
	const handoff = scope.handoffs.findLast(
		(other) => other.marker === marker || !other.marker.isConnected,
	)

	scope.handoffs = []

	if (handoff === undefined || motion === 'none') return undefined

	if (!(flow || travelsOnInput(marker, handoff, scope))) return undefined

	// A mark that takes the place of a mark in the same item paints at once, such
	// as when a new width breaks a word across two lines.
	if (flow && handoff.marker !== marker && handoff.item.contains(marker)) return undefined

	const start = departure(handoff)

	if (start === null) return undefined

	if (motion === 'reduced') return dissolveMark(marker, handoff, scope.ink, flow)

	const to = marker.getBoundingClientRect()

	if (isEmpty(to)) return undefined

	if (flow && !sameLine(start, to)) return dissolveMark(marker, handoff, scope.ink, flow)

	const from = lockAxis(start, to, axis)

	if (sameBox(from, to)) return undefined

	return travelMark(marker, { from, to, ink: scope.ink, flow }, handoff, speed)
}

/** The `border-radius` of `corners` in px on the screen, inside a box scaled by `sx` and `sy`. */
function scaledRadius(corners: MarkCorners, sx: number, sy: number): string {
	if (sx === 0 || sy === 0) return '0'

	const across = corners.map((corner) => `${corner / sx}px`).join(' ')

	const down = corners.map((corner) => `${corner / sy}px`).join(' ')

	return `${across} / ${down}`
}

/**
 * Moves `marker` from `from` to its box at rest, on `runTravel` at `speed`.
 *
 * The mark moves with a 2D translate and a scale, so it gets no compositing
 * layer in WebKit, and the label of its item stays above it. The corners are
 * scaled back in each frame, so they keep their radius on the screen. In a
 * scope with an `ink` id, the ink of each label of the scope splits at the
 * edge of the mark in the same frame (`splitInk`). When the key that moves the
 * mark also moves the focus to its item, the mark carries the focus ring of
 * the item in the same frame (`rideRing`). An outline of the mark paints on a
 * box with no scale, so it keeps its width (`holdOutline`).
 */
function travelMark(
	marker: HTMLElement,
	{ from, to, ink, flow }: { from: Box; to: Box; ink: string | undefined; flow: boolean },
	handoff: MarkHandoff,
	speed: number,
): () => void {
	const toCorners = measureCorners(marker, to)

	marker.dataset.traveling = ''

	// The outline of the mark takes the stacking of the mark while it travels.
	const outline = holdOutline(marker, to, toCorners)

	// The ring hides the outline of the focused label before the split copies
	// the label, so no copy draws a second ring.
	const ring = rideRing(marker, handoff, to, toCorners)

	const split = ink === undefined ? undefined : splitInk(marker, ink, from, to)

	function paint(frame: TravelFrame) {
		const { box, corners } = frame

		const sx = box.width / to.width

		const sy = box.height / to.height

		travelCorners.set(marker, corners)

		marker.style.transform = `translate(${box.left - to.left}px, ${box.top - to.top}px) scale(${sx}, ${sy})`

		marker.style.borderRadius = scaledRadius(corners, sx, sy)

		split?.paint(frame)

		ring?.paint(frame)

		outline?.paint(frame)
	}

	let stop = () => {}

	function rest() {
		stop()

		split?.rest()

		ring?.rest()

		outline?.rest()

		travelCorners.delete(marker)

		marker.style.removeProperty('transform')

		marker.style.removeProperty('transform-origin')

		marker.style.removeProperty('border-radius')

		delete marker.dataset.traveling
	}

	marker.style.transformOrigin = '0 0'

	// The first frame of the travel paints in the commit, before the spring ticks.
	stop = runTravel(
		{
			from,
			to,
			rest: handoff.rest,
			corners: handoff.corners,
			toCorners,
			flow,
		},
		paint,
		rest,
		speed,
	)

	return rest
}
