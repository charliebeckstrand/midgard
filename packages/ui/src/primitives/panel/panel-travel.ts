import type { SpringOptions } from 'motion'
import { easeOut, mix, spring } from 'motion'
import type { Playing } from '../../utilities/motion-clock'
import { afterPaint, play } from '../../utilities/motion-clock'
import type { OverlayDim } from '../../utilities/overlay-dim'

/** The edge that a panel slides from. `start` and `end` follow the direction of the text. @internal */
export type PanelEdge = 'top' | 'right' | 'bottom' | 'left' | 'start' | 'end'

/** The motion of a panel (`ugoki.panel`). @internal */
export type PanelMotion = {
	/** The first slide of a drawer from its edge. */
	drawerEnter: SpringOptions
	/** The slide to rest of other panels, and the return after a swipe. */
	enter: SpringOptions
	/** The slide off the edge. */
	exit: SpringOptions
	/** The time in ms of a panel that does not slide. */
	fade: number
}

/**
 * Where a panel is: the share of it that is off its edge, from 0 at rest to 1,
 * and its opacity.
 */
type Place = { away: number; opacity: number }

const REST: Place = { away: 0, opacity: 1 }

/** The travel of a panel from place to place, at even steps. */
type Travel = { to: 'rest' | 'hidden'; places: readonly Place[]; playing: Playing | null }

/** The time between two keyframes of a travel, in milliseconds. */
const STEP = 1000 / 120

/**
 * The steps that a still panel waits at the start of its travel. An animation has a clock
 * before it is on the screen, and an iPhone shows its first frame some frames late. The
 * panel would then come up in the middle of its slide. The wait covers most of that time.
 * A browser that shows the animation earlier shows a still panel for those steps. A panel
 * that already moves, or that a finger throws, has no wait, because it would stop.
 */
const LEAD_IN = 4

/**
 * How far past the edge an exit aims, as a share of the distance to the edge. A
 * spring that aims at the edge slows into it, and the panel creeps over its last
 * pixels. The exit ends where the panel crosses the edge.
 */
const LEAD = 0.25

/** The distance from its rest, in px, at which an enter ends. The rest of the spring is too slow and too small to see. */
const HOME = 0.5

/** The width in px of the ring of a panel, which is outside its box. A hidden panel hides it too. */
const RING = 1

/**
 * The share of the dim behind a panel at `place`. This is the one rule of the
 * dim: it is whole at the rest of the panel, and clear where the panel is hidden.
 */
const dimShare = ({ away, opacity }: Place) => (1 - away) * opacity

/** The slide of a panel off its edge. */
type Slide = {
	/** The distance from the rest of the panel to the place where it is hidden, in px. */
	reach: number
	/** The `translate` of the panel with the share `away` of its slide behind it. */
	translate: (away: number) => string
}

/**
 * The place of `panel` in `box`, in the layout. The sum of the offsets leaves out
 * each `transform` between the two, such as the one of a layout animation, which
 * also makes its element the `offsetParent`.
 */
function measureOffset(panel: HTMLElement, box: Element | null) {
	let top = panel.offsetTop

	let left = panel.offsetLeft

	let parent = panel.offsetParent

	while (parent instanceof HTMLElement && parent !== box) {
		top += parent.offsetTop

		left += parent.offsetLeft

		parent = parent.offsetParent
	}

	return { top, left }
}

/**
 * Measures the slide of `panel` off `edge` of `box`. A panel that floats clear of
 * the edge goes over that gap too. The size of the panel stays a percentage, so the
 * slide follows a panel that grows.
 */
function measureSlide(panel: HTMLElement, edge: PanelEdge, box: Element | null): Slide {
	const { offsetWidth, offsetHeight } = panel

	const { top, left } = measureOffset(panel, box)

	const build = (axis: 'x' | 'y', sign: 1 | -1, size: number, gap: number): Slide => ({
		reach: size + gap + RING,
		translate: (away) => {
			const share = sign * away

			const length = `calc(${share * 100}% + ${share * (gap + RING)}px)`

			return axis === 'x' ? length : `0px ${length}`
		},
	})

	if (edge === 'top') return build('y', -1, offsetHeight, top)

	if (edge === 'bottom') {
		return build('y', 1, offsetHeight, (box?.clientHeight ?? 0) - top - offsetHeight)
	}

	const rtl = getComputedStyle(panel).direction === 'rtl'

	if (edge === 'left' || edge === (rtl ? 'end' : 'start')) {
		return build('x', -1, offsetWidth, left)
	}

	return build('x', 1, offsetWidth, (box?.clientWidth ?? 0) - left - offsetWidth)
}

/**
 * The distances from the rest of a spring that goes from `from` to `to` px, one
 * for each {@link STEP}. It starts at `velocity` px per second, and it ends where
 * it passes `end`, or within {@link HOME} of the rest.
 */
function buildSlide(
	options: SpringOptions,
	{ from, to, end, velocity }: { from: number; to: number; end: number; velocity: number },
): number[] {
	const generator = spring({ ...options, keyframes: [from, to], velocity })

	const offsets: number[] = []

	for (let ended = from === end; !ended; ) {
		const { value, done } = generator.next(offsets.length * STEP)

		ended = done || (to > from ? value >= end : value <= HOME)

		// A panel does not go above its rest.
		offsets.push(ended ? end : Math.max(0, value))
	}

	return offsets
}

/** Reads the setup of a panel at the start of each travel. @internal */
export type PanelTravelOptions = {
	/** The edge that the panel slides from, or none for a panel that fades in its place. */
	readEdge: () => PanelEdge | undefined
	/**
	 * The box whose edge the panel slides from.
	 *
	 * @defaultValue The `offsetParent` of the panel.
	 */
	readBox?: () => Element | null
	/** Whether the panel fades and does not slide. The finger of the reader still moves it. */
	readReducedMotion: () => boolean
	motion: PanelMotion
}

/** What {@link createPanelTravel} gives. @internal */
export type PanelTravel = {
	/** Takes the dim under the panel, or `null` as the overlay leaves the page. */
	setDim: (dim: OverlayDim | null) => void
	/**
	 * Shows `panel`, and calls `onArrive` when it is at rest. A panel that is new in the
	 * page starts hidden. With `atRest`, it starts at its rest and does not arrive. The
	 * function that it gives ends the wait.
	 */
	open: (panel: HTMLElement, onArrive: () => void, atRest: boolean) => () => void
	/**
	 * Hides the panel, and calls `onGone` at the end of the exit. The function that it
	 * gives ends the wait.
	 */
	close: (onGone: () => void) => () => void
	/**
	 * Starts the travel now, from the place of the panel at `velocity` px per second away
	 * from its rest. It calls `onEnd` at the end of the travel. A travel that another one or
	 * a finger stops does not end.
	 */
	go: (to: 'rest' | 'hidden', velocity?: number, onEnd?: () => void) => void
	/** Whether a travel runs. */
	isMoving: () => boolean
	/** Whether a travel or a finger has the panel off its rest. */
	isAway: () => boolean
	/** Stops the panel where it is, and gives its distance from the rest in px. */
	grab: () => number
	/** Puts the panel `offset` px from its rest. */
	drag: (offset: number) => void
}

/**
 * Creates the one motion of a panel and of the dim behind it.
 *
 * A panel has one place, from its rest to hidden. Each open, each close, and each
 * move of a finger changes that place, and the dim shows the same share. The two
 * thus start together, move together, and end together, for a panel that slides
 * from an edge and for a panel that fades in its place.
 *
 * `open` and `close` start the travel after the paint of their commit
 * (`afterPaint`). The first frame of an open mounts and paints the panel, and the
 * first frame of a close can render the page. An animation that starts in that
 * frame runs while the frame is not on the screen. The reader then sees the panel
 * start in the middle of its slide. For that frame, the panel holds its place, in
 * a layer that the frame paints, and for the first steps of the travel
 * ({@link LEAD_IN}). A travel that already runs goes on.
 *
 * A panel that a finger threw off its edge is gone before its close, so that close
 * ends at once. Each other close takes the time of an exit, also for a panel that did
 * not start to show. The trigger takes no Enter until the overlay leaves the page
 * (`useFocusReturn`), so a fast second Enter does not open it again.
 *
 * The travel runs in the animation engine of the browser, so in Chromium it keeps its
 * frames while React renders. The dim of the ground of the page is the exception: a
 * long render holds it (`createPageDim`). WebKit can hold the full travel for that
 * time (`usePanelSwipe`). The place is a percentage of the panel, so a panel that
 * grows during the slide stays on its way. The panel rests with no `translate` and
 * no layer. Such a style makes the panel a containing block for fixed descendants.
 *
 * A toast slides in on this motion too. It has no dim, and it leaves with an exit
 * of its own, so it calls only `open`.
 *
 * @internal
 */
export function createPanelTravel({
	readEdge,
	readBox,
	readReducedMotion,
	motion,
}: PanelTravelOptions): PanelTravel {
	let panel: HTMLElement | null = null

	let dim: OverlayDim | null = null

	/** Where the panel is, or where its travel ends. */
	let place = REST

	let running: Travel | null = null

	/** Whether a travel took the panel off its edge, and nothing moved it since. */
	let isGone = false

	let onArrive = () => {}

	let onGone = () => {}

	/** The edge that the travel uses, or none for a panel that fades. */
	const readSlideEdge = () => (readReducedMotion() ? undefined : readEdge())

	const measure = (node: HTMLElement, edge: PanelEdge) =>
		measureSlide(node, edge, readBox ? readBox() : node.offsetParent)

	/** Puts the panel at `next`, in a layer of its own. */
	function put(next: Place) {
		place = next

		isGone = false

		if (!panel) return

		const { away, opacity } = next

		const edge = readEdge()

		panel.style.translate = edge && away > 0 ? measure(panel, edge).translate(away) : ''

		panel.style.opacity = opacity === 1 ? '' : String(opacity)

		panel.style.willChange = readSlideEdge() ? 'translate' : 'opacity'
	}

	/** Holds the panel and its dim at `next`. */
	function hold(next: Place) {
		put(next)

		dim?.hold(dimShare(next))
	}

	/** The step on the clock of the panel, also between two keyframes. */
	function currentStep({ playing, places }: Travel) {
		return (playing?.progress() ?? 1) * (places.length - 1)
	}

	/** The place at a step of the travel. */
	function atStep({ places }: Travel, step: number): Place {
		const before = places[Math.floor(step)] ?? REST

		const after = places[Math.ceil(step)] ?? REST

		return {
			away: mix(before.away, after.away)(step % 1),
			opacity: mix(before.opacity, after.opacity)(step % 1),
		}
	}

	/** Stops a travel, and gives the place of the panel now. */
	function stop(): Place {
		if (running) {
			place = atStep(running, currentStep(running))

			running.playing?.cancel()

			running = null
		}

		return place
	}

	/** Ends at the rest, or hidden. */
	function land(to: Travel['to']) {
		if (to === 'hidden') {
			isGone = true

			onGone()

			return
		}

		put(REST)

		if (panel) panel.style.willChange = ''

		dim?.rest()

		onArrive()
	}

	/** The places of a panel that slides over `reach` px from `from` to its rest or off its edge. */
	function slide(
		reach: number,
		from: Place,
		to: Travel['to'],
		velocity: number,
		enter: SpringOptions,
	): Place[] {
		const start = from.away * reach

		const offsets =
			to === 'rest'
				? buildSlide(enter, { from: start, to: 0, end: 0, velocity })
				: buildSlide(motion.exit, {
						from: start,
						to: reach + (reach - start) * LEAD,
						end: reach,
						velocity: Math.max(0, velocity),
					})

		return offsets.map((offset) => ({ away: offset / reach, opacity: 1 }))
	}

	/**
	 * The places of a panel that fades from `from`. A panel that a finger moved fades
	 * out where it is. At a return, it is at its rest at once, and it fades in there
	 * from the dim that the finger left.
	 */
	function fade(from: Place, to: Travel['to']): Place[] {
		const start = to === 'rest' ? { away: 0, opacity: dimShare(from) } : from

		const end = to === 'rest' ? 1 : 0

		if (to === 'rest' && start.opacity === end) return []

		const steps = Math.round(motion.fade / STEP)

		return Array.from({ length: steps + 1 }, (_, step) => ({
			away: start.away,
			opacity: mix(start.opacity, end)(easeOut(step / steps)),
		}))
	}

	function go(to: Travel['to'], velocity = 0, onEnd = () => {}, enter = motion.enter) {
		if (!panel || running?.to === to) return

		const isStill = !running && velocity === 0

		const from = stop()

		// A panel that is off its edge has no way left to slide, so its exit is a fade there.
		const edge = to === 'hidden' && from.away === 1 ? undefined : readSlideEdge()

		const path = edge && measure(panel, edge)

		const way = path ? slide(path.reach, from, to, velocity, enter) : fade(from, to)

		const [start] = way

		const end = way.at(-1)

		if (!start || !end) {
			land(to)

			onEnd()

			return
		}

		const places = isStill ? [...Array<Place>(LEAD_IN).fill(start), ...way] : way

		const travel: Travel = { to, places, playing: null }

		const duration = (places.length - 1) * STEP

		running = travel

		// The panel stays at the end of the travel.
		put(end)

		dim?.travel(places.map(dimShare), duration)

		const keyframes = places.map(({ away, opacity }) =>
			path ? { translate: path.translate(away) } : { opacity },
		)

		travel.playing = play(panel, keyframes, duration, () => {
			if (running !== travel) return

			running = null

			land(to)

			onEnd()
		})
	}

	// Keep the first paint and the still frames on iPhone. A drawer that reverses an exit keeps the usual spring.
	function startOpen() {
		const enter = !running && panel?.dataset.slot === 'drawer' ? motion.drawerEnter : motion.enter

		go('rest', 0, undefined, enter)
	}

	return {
		setDim: (next) => {
			dim = next

			// A second overlay can move the dim from a scrim to the page
			// during a slide. Join the slide where it is, not at its end.
			if (dim && running) {
				const step = currentStep(running)

				const share = dimShare(atStep(running, step))

				dim.hold(share)

				const rest = running.places.slice(Math.floor(step) + 1)

				if (rest.length) {
					dim.travel([share, ...rest.map(dimShare)], (running.places.length - 1 - step) * STEP)
				}
			} else if (place !== REST) dim?.hold(dimShare(place))
		},
		open: (node, arrive, atRest) => {
			const isNew = node !== panel

			// The travel of a node that another one replaces has nothing to move.
			if (isNew) stop()

			panel = node

			// A panel that was at its rest from the start does not arrive there.
			if (!atRest) onArrive = arrive

			if (isNew && atRest) {
				place = REST

				return () => {}
			}

			if (isNew) place = readSlideEdge() ? { away: 1, opacity: 1 } : { away: 0, opacity: 0 }

			if (!running) hold(place)

			const cancel = afterPaint(startOpen)

			return () => {
				cancel()

				onArrive = () => {}
			}
		},
		close: (gone) => {
			onGone = gone

			const stopWaiting = () => {
				onGone = () => {}
			}

			if (running?.to === 'hidden') return stopWaiting

			if (isGone) {
				// The close runs in a layout effect, and the owner of the exit takes its end only
				// after the effects of that commit.
				let waits = true

				queueMicrotask(() => {
					if (waits) gone()
				})

				return () => {
					waits = false

					stopWaiting()
				}
			}

			if (!running) hold(place)

			const cancel = afterPaint(() => go('hidden'))

			return () => {
				cancel()

				stopWaiting()
			}
		},
		go,
		isMoving: () => running !== null,
		isAway: () => running !== null || place !== REST,
		grab: () => {
			const from = stop()

			hold(from)

			const edge = readEdge()

			return panel && edge ? from.away * measure(panel, edge).reach : 0
		},
		drag: (offset) => {
			const edge = readEdge()

			if (!panel || !edge) return

			hold({ ...place, away: Math.min(1, offset / measure(panel, edge).reach) })
		},
	}
}
