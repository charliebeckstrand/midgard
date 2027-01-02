'use client'

import type { AnimationPlaybackControls } from 'motion'
import { animate, frame } from 'motion'
import type { RefObject } from 'react'
import { useRef } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useResizeObserver } from '../../hooks/use-resize-observer'
import { k } from '../../recipes/kata/lightbox'
import type { LightboxLayout, LightboxParts } from './lightbox-flight'
import {
	fly,
	frameView,
	measureCenter,
	paintFrame,
	readFrame,
	stopRadius,
	thumbnailFrame,
} from './lightbox-flight'
import type { LightboxBox, LightboxPoint, LightboxView } from './lightbox-utilities'
import {
	RESTING_TRANSFORM,
	REST_VIEW,
	ZOOM_DOUBLE_TAP,
	constrainView,
	dismissFrame,
	followTransforms,
	panView,
	restingFrame,
	viewTransform,
	zoomView,
} from './lightbox-utilities'

/** The moves of the photo in the center that a {@link useLightboxPose} gives. @internal */
export type LightboxPose = {
	/**
	 * Raises the photo from `thumbnail` to its place on the stage. During a
	 * return, the same photo rises from the frame that it paints.
	 */
	raise: (thumbnail: HTMLElement | undefined) => void
	/**
	 * Takes the photo back into `thumbnail`, from the frame that it paints now.
	 * It resolves when the photo lands.
	 */
	lower: (thumbnail: HTMLElement | undefined) => Promise<void>
	/** Moves the photo to `dx` and `dy` from rest, as a swipe to close does. */
	carry: (dx: number, dy: number) => void
	/** Takes a photo that a swipe to close carries back to rest. */
	restore: () => void
	/** Whether the photo shows at a scale above 1. */
	zoomed: () => boolean
	/**
	 * Holds the photo where it paints now, as the start of a pinch or a pan. It
	 * reads the layout once.
	 */
	hold: () => void
	/** Pinches from the two points of the hold to the two points that the fingers are at now. */
	pinch: (
		from: readonly [LightboxPoint, LightboxPoint],
		to: readonly [LightboxPoint, LightboxPoint],
	) => void
	/** Pans by `dx` and `dy` from the view of the hold. */
	pan: (dx: number, dy: number) => void
	/** Ends a pinch or a pan: the photo goes back inside the limits of the stage. */
	release: () => void
	/** Zooms into `point` of the viewport, or back to rest when the photo is zoomed. */
	toggle: (point: LightboxPoint) => void
	/**
	 * Zooms by `factor` about the center of the stage, from the view that the
	 * last zoom ends at. The scale stays between 1 and the largest scale.
	 */
	zoomBy: (factor: number) => void
	/** Moves a zoomed photo by `dx` and `dy`, inside the limits of the stage. */
	move: (dx: number, dy: number) => void
	/** Takes a zoomed photo back to rest. */
	unzoom: () => void
	/** Puts the photo at rest at once: it ends each move, hold, and zoom. */
	rest: () => void
}

/** A style that a move writes: the transform of the slot, or the transform or the opacity of the photo. */
type Channel = 'slot' | 'photo' | 'opacity'

/** The move that runs: its tweens, the photo that they move, and the styles that they write on it. */
type Move = LightboxParts & {
	channels: readonly Channel[]
	tweens: readonly AnimationPlaybackControls[]
}

/** The midpoint and the distance of two points: the center and the size of a pinch. */
function getSpan([a, b]: readonly [LightboxPoint, LightboxPoint]) {
	return {
		center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
		gap: Math.hypot(a.x - b.x, a.y - b.y),
	}
}

/** The view that the photo paints now, while any move transforms it. */
function paintedView(layout: LightboxLayout): LightboxView {
	return frameView(readFrame(layout), layout.rest)
}

/** The box of the photo at rest, from the top left corner of the stage. */
function stageBox({ rest, stage }: LightboxLayout): LightboxBox {
	return { ...rest, x: rest.x - stage.x, y: rest.y - stage.y }
}

/** The opacity that `element` paints now. */
function paintedOpacity(element: HTMLElement): number {
	return Number(getComputedStyle(element).opacity)
}

/**
 * Owns the pose of the photo in the center of a lightbox: its place, its scale,
 * its clip, and its opacity. The raise from the thumbnail, the return to it, the
 * zoom, and the swipe to close all move the photo here, and nothing else writes
 * a transform, a radius, or an opacity on the photo or on its slot.
 *
 * One move runs at a time. A move that starts ends the move that runs, which
 * leaves no style behind. When the new move goes on from the place that the
 * photo paints, it reads that place first. The step of the track moves another
 * element, so a slide runs at the same time as a move of the photo.
 *
 * The raise paints the photo over its thumbnail in the first frame, with the
 * crop and the radius of the thumbnail. It cuts the photo to the part of the
 * thumbnail that the reader sees (see `raisedFrame`). So a thumbnail that a
 * sticky bar or a scroll container hides in part does not paint its hidden part
 * over the bar. It then moves the photo and its clip to the photo at rest, and
 * the corners of the clip become square on the way. The return plays the same
 * flight backward, from the frame that the photo paints at that time. So a
 * close during the raise, or while a finger holds the photo, turns the photo
 * around where it is. Under reduced motion, or when the reader sees no part of
 * the thumbnail, the photo fades in and out at its place on the stage. A page
 * names the edges that its sticky bars cover with `scroll-padding` on the scroller.
 *
 * A pinch scales the photo about the point between the fingers, and a pan moves
 * a zoomed photo. A double tap zooms into the point that it taps, and a second
 * double tap goes back to rest. While the photo is zoomed, the stage has
 * `data-zoomed`. A zoomed photo covers the stage on each axis where it is
 * larger than the stage, and it stays inside the stage on each other axis (see
 * `constrainView`). A pan past those limits follows the finger at a fraction
 * of its travel, and the photo goes back inside them at the lift. When the
 * stage changes size, a zoomed photo goes inside the new limits at once.
 *
 * A swipe to close carries the photo with the finger, and fades the scrim and
 * the controls as it travels. The stage has `data-raised` during the swipe and
 * during the return, so the photo moves over the controls. It has `data-carried`
 * only while the finger holds the photo, and `data-fading` while a raise with no
 * flight fades the photo in.
 *
 * Each move writes only `transform` and `opacity`, a flight also the radius of
 * its clip, and a swipe to close or a return also `--tuck`. Under reduced
 * motion, a zoom, a lift, and a restore land at once, and the content fades with no move.
 *
 * @param trackRef - The track of the stage. The photo in its center slot moves.
 * @param dimmed - The scrim and the controls, which a swipe to close fades.
 * @param followers - The layer of what is beside the photo (see `LightboxEdge`), and the content
 * under it. They move with the photo in a flight and in a swipe to close (see `followTransforms`).
 * The travel of the swipe also puts the edge behind the photo and fades the content (`--tuck`).
 * @internal
 */
export function useLightboxPose(
	trackRef: RefObject<HTMLElement | null>,
	dimmed: () => readonly (HTMLElement | null)[],
	followers: () => readonly (HTMLElement | null)[],
): LightboxPose {
	const readReducedMotion = usePrefersReducedMotionReader()

	// The move that runs. A return stays here after it lands, until the viewer
	// unmounts, because a reopen can come first.
	const running = useRef<Move | null>(null)

	// The photo that a move last posed with no tween, and its transform there.
	const posed = useRef<(LightboxParts & { transform: string }) | null>(null)

	// The zoom that the photo paints, or the end of the zoom that runs.
	const view = useRef(REST_VIEW)

	// The view and the layout at the start of a pinch or a pan.
	const base = useRef<{ view: LightboxView; layout: LightboxLayout } | null>(null)

	// The layout of the photo that a swipe to close carries, and the opacity of the scrim.
	const carried = useRef<{ layout: LightboxLayout; opacity: number } | null>(null)

	// The transforms of the followers, when no tween moves them.
	const trailed = useRef<readonly string[]>([])

	const measure = () => measureCenter(trackRef.current)

	const stamp = (
		name: 'data-zoomed' | 'data-raised' | 'data-carried' | 'data-fading',
		on: boolean,
	) => trackRef.current?.parentElement?.toggleAttribute(name, on)

	// Paints the scrim and the controls at `opacity`, or at rest with `''`.
	const dim = (opacity: string) => {
		for (const element of dimmed()) if (element) element.style.opacity = opacity
	}

	// Moves the followers to `transforms`, or back to rest with none.
	const trail = (transforms: readonly string[] = []) => {
		trailed.current = transforms

		for (const [part, element] of followers().entries()) {
			if (element) element.style.transform = transforms[part] ?? ''
		}
	}

	// Puts the followers away, from 0 for all of them in view to 1 for none.
	const tuck = (share: number) => {
		for (const element of followers()) element?.style.setProperty('--tuck', String(share))
	}

	// Takes the styles of a move off, except the styles in `keep`. A photo that
	// is posed keeps its pose.
	const clear = ({ slot, photo }: LightboxParts, keep: readonly Channel[] = []) => {
		if (!keep.includes('slot')) {
			slot.style.transform = 'none'

			slot.style.borderRadius = ''
		}

		if (!keep.includes('photo')) {
			photo.style.transform = posed.current?.photo === photo ? posed.current.transform : 'none'
		}

		if (!keep.includes('opacity')) photo.style.opacity = ''
	}

	// Ends the move that runs. A canceled tween writes nothing in a later frame,
	// as a stopped tween does, and its promise does not resolve.
	//
	// A tween that landed is different. Motion keeps its last frame in a motion
	// value, and writes that value in its next render step. The end can come
	// before that step, so the styles go off again after it, except the styles
	// that the next move of the same photo writes.
	const end = () => {
		const move = running.current

		if (!move) return

		stamp('data-fading', false)

		running.current = null

		for (const tween of move.tweens) tween.cancel()

		stopRadius(move.slot)

		clear(move)

		trail()

		frame.postRender(() => {
			const next = running.current

			clear(move, next?.photo === move.photo ? next.channels : [])

			// A swipe to close carries the followers with no tween.
			if (!next) trail(trailed.current)
		})
	}

	const rest = () => {
		const last = posed.current

		posed.current = null

		view.current = REST_VIEW

		base.current = null

		carried.current = null

		end()

		if (last) clear(last)

		trail()

		tuck(0)

		dim('')

		stamp('data-zoomed', false)

		stamp('data-raised', false)

		stamp('data-carried', false)
	}

	// Runs `tweens` as the move of the photo. `land` runs after Motion writes the
	// last frame of the tweens, unless another move came first. The tweens land
	// together: Motion ends a tween at once when all of its steps are the same,
	// as for the photo when its thumbnail has the size of the photo at rest.
	const run = (
		{ slot, photo }: LightboxParts,
		channels: readonly Channel[],
		tweens: readonly AnimationPlaybackControls[],
		land?: () => void,
	): Promise<void> => {
		const move = { slot, photo, channels, tweens }

		running.current = move

		return Promise.all(tweens.map((tween) => tween.finished)).then(() => {
			if (!land) return

			frame.postRender(() => {
				if (running.current === move) land()
			})
		})
	}

	const pose = ({ slot, photo }: LightboxParts, transform: string) => {
		posed.current = { slot, photo, transform }

		photo.style.transform = transform
	}

	// Poses the photo at `next`. A photo at a scale of 1 does not pan, so it is at rest.
	const poseView = (parts: LightboxParts, next: LightboxView) => {
		const resting = next.scale === 1

		view.current = resting ? REST_VIEW : next

		stamp('data-zoomed', next.scale > 1)

		pose(parts, resting ? 'none' : viewTransform(next))
	}

	// Zooms the photo to `next`, from the place that it paints.
	const zoomTo = (layout: LightboxLayout, next: LightboxView) => {
		const from = viewTransform(paintedView(layout))

		rest()

		if (readReducedMotion()) {
			poseView(layout, next)

			return
		}

		const tween = animate(layout.photo, { transform: [from, viewTransform(next)] }, k.motion.step)

		poseView(layout, next)

		// The end of the move leaves the photo in its pose.
		run(layout, ['photo'], [tween], end)
	}

	// A new size of the stage, such as the turn of a phone, moves the photo at
	// rest and the limits of its view. A pinch or a pan goes on from the new layout.
	useResizeObserver(trackRef, () => {
		const layout = view.current.scale > 1 ? measure() : null

		if (!layout) return

		end()

		if (base.current) base.current.layout = layout

		poseView(layout, constrainView(view.current, stageBox(layout), layout.stage))
	})

	// The frame of the photo over its thumbnail, or `undefined` when the photo fades.
	const frameOver = (thumbnail: HTMLElement | undefined, { rest: box }: LightboxLayout) =>
		thumbnail && !readReducedMotion() ? thumbnailFrame(thumbnail, box) : undefined

	return {
		raise: (thumbnail) => {
			const layout = measure()

			if (!layout) return

			const { photo } = layout

			// What the same photo paints on its way back.
			const painted =
				running.current?.photo === photo
					? { frame: readFrame(layout), opacity: paintedOpacity(photo) }
					: undefined

			rest()

			const raised = frameOver(thumbnail, layout)

			if (!raised) {
				stamp('data-fading', true)

				const from = painted?.opacity ?? 0

				photo.style.opacity = String(from)

				run(layout, ['opacity'], [animate(photo, { opacity: [from, 1] }, k.motion.fade)], end)

				return
			}

			const start = painted?.frame ?? raised

			// The first paint shows the photo at the start, before Motion starts.
			paintFrame(layout, start)

			run(
				layout,
				['slot', 'photo'],
				fly(layout, start, restingFrame(layout.rest), followers()),
				end,
			)
		},
		lower: (thumbnail) => {
			const layout = measure()

			if (!layout) return Promise.resolve()

			const { photo } = layout

			const from = readFrame(layout)

			const opacity = paintedOpacity(photo)

			const shades = dimmed().map((element) => element && paintedOpacity(element))

			const landing = frameOver(thumbnail, layout)

			rest()

			// The photo, the scrim, and the controls stay as they paint now, and the
			// photo goes back to its thumbnail over the controls.
			paintFrame(layout, from)

			trail(followTransforms(frameView(from, layout.rest), layout.rest.height))

			tuck(1)

			for (const [at, element] of dimmed().entries()) {
				if (element) element.style.opacity = String(shades[at])
			}

			stamp('data-raised', true)

			if (landing) {
				return run(layout, ['slot', 'photo'], fly(layout, from, landing, followers()))
			}

			photo.style.opacity = String(opacity)

			return run(
				layout,
				['slot', 'photo', 'opacity'],
				[animate(photo, { opacity: [opacity, 0] }, k.motion.fade)],
			)
		},
		carry: (dx, dy) => {
			let held = carried.current

			if (!held) {
				const layout = measure()

				if (!layout) return

				rest()

				held = { layout, opacity: 1 }

				carried.current = held

				stamp('data-raised', true)

				stamp('data-carried', true)
			}

			const { layout } = held

			const { view, progress } = dismissFrame({ x: dx, y: dy }, layout.rest, layout.stage.height)

			held.opacity = 1 - progress

			pose(layout, viewTransform(view))

			trail(followTransforms(view, layout.rest.height))

			tuck(progress)

			dim(String(held.opacity))
		},
		restore: () => {
			const held = carried.current

			const photoFrom = posed.current?.transform

			if (!held || !photoFrom) return

			if (readReducedMotion()) {
				rest()

				return
			}

			carried.current = null

			stamp('data-carried', false)

			tuck(0)

			const fades = dimmed().flatMap((element) =>
				element ? [animate(element, { opacity: [held.opacity, 1] }, k.motion.step)] : [],
			)

			const from = [photoFrom, ...trailed.current]

			const back = [held.layout.photo, ...followers()].flatMap((element, part) =>
				element
					? [animate(element, { transform: [from[part] ?? '', RESTING_TRANSFORM] }, k.motion.step)]
					: [],
			)

			run(held.layout, ['photo'], [...back, ...fades], rest)
		},
		zoomed: () => view.current.scale > 1,
		hold: () => {
			const layout = measure()

			if (!layout) return

			if (running.current) {
				const painted = paintedView(layout)

				rest()

				poseView(layout, painted)
			}

			base.current = { view: view.current, layout }
		},
		pinch: (from, to) => {
			const held = base.current

			if (!held) return

			const start = getSpan(from)

			const now = getSpan(to)

			if (start.gap === 0) return

			const { layout } = held

			const { stage } = layout

			const local = (point: LightboxPoint) => ({ x: point.x - stage.x, y: point.y - stage.y })

			const scale = (held.view.scale * now.gap) / start.gap

			poseView(
				layout,
				zoomView(held.view, local(start.center), local(now.center), scale, stageBox(layout), stage),
			)
		},
		pan: (dx, dy) => {
			const held = base.current

			if (!held) return

			const { layout } = held

			poseView(layout, panView(held.view, dx, dy, stageBox(layout), layout.stage))
		},
		release: () => {
			const layout = base.current?.layout

			if (!layout) return

			zoomTo(layout, constrainView(view.current, stageBox(layout), layout.stage))
		},
		toggle: (point) => {
			const layout = measure()

			if (!layout) return

			const { stage } = layout

			const at = { x: point.x - stage.x, y: point.y - stage.y }

			zoomTo(
				layout,
				view.current.scale > 1
					? REST_VIEW
					: zoomView(REST_VIEW, at, at, ZOOM_DOUBLE_TAP, stageBox(layout), stage),
			)
		},
		zoomBy: (factor) => {
			const layout = measure()

			if (!layout) return

			const { stage } = layout

			const center = { x: stage.width / 2, y: stage.height / 2 }

			const { scale } = view.current

			zoomTo(
				layout,
				zoomView(view.current, center, center, scale * factor, stageBox(layout), stage),
			)
		},
		move: (dx, dy) => {
			const layout = view.current.scale > 1 ? measure() : null

			if (!layout) return

			const { x, y, scale } = view.current

			zoomTo(layout, constrainView({ scale, x: x + dx, y: y + dy }, stageBox(layout), layout.stage))
		},
		unzoom: () => {
			const layout = view.current.scale > 1 ? measure() : null

			if (layout) zoomTo(layout, REST_VIEW)
		},
		rest,
	}
}
