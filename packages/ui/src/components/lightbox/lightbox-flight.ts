import type { AnimationPlaybackControls } from 'motion'
import { animate, cancelFrame, easeOut, frame } from 'motion'
import { k } from '../../recipes/kata/lightbox'
import { clamp } from '../../utilities/clamp'
import type { LightboxBox, LightboxFrame, LightboxView } from './lightbox-utilities'
import {
	followTransforms,
	frameTransforms,
	getOverlap,
	mixFrames,
	paintedFrame,
	raisedFrame,
	slotRadius,
} from './lightbox-utilities'

/**
 * The number of steps in which a flight samples its curve. A frame of a flight
 * is not a straight mix of the transforms of its ends. Thus the flight gives
 * the transforms of each step, and the browser moves straight between them.
 */
const FLIGHT_STEPS = 24

/** The photo in the center of the stage, and its slot, which is the clip of a flight. @internal */
export type LightboxParts = { slot: HTMLElement; photo: HTMLElement }

/**
 * The photo in the center and its layout, from one read. The boxes have no
 * transform. The offsets read the layout with no transform, so the boxes are
 * correct while a move transforms the photo. @internal
 */
export type LightboxLayout = LightboxParts & {
	/** The box of the track, which includes its travel. */
	stage: LightboxBox
	/** The box of the slot. */
	clip: LightboxBox
	/** The box of the photo at rest. */
	rest: LightboxBox
}

/** The slot of a photo by its place from the center: `-1`, `0`, or `1`. @internal */
export function slotAt(track: HTMLElement, offset: number): HTMLElement | null {
	return track.querySelector<HTMLElement>(`:scope > [data-offset="${offset}"]`)
}

/** Reads the layout of the photo in the center slot of `track`, or `null` when there is none. @internal */
export function measureCenter(track: HTMLElement | null): LightboxLayout | null {
	const slot = track && slotAt(track, 0)

	const photo = slot?.querySelector<HTMLElement>('img')

	if (!track || !slot || !photo) return null

	const stage = track.getBoundingClientRect()

	const clip = {
		x: stage.x + slot.offsetLeft,
		y: stage.y + slot.offsetTop,
		width: slot.offsetWidth,
		height: slot.offsetHeight,
	}

	const rest = {
		x: clip.x + photo.offsetLeft,
		y: clip.y + photo.offsetTop,
		width: photo.offsetWidth,
		height: photo.offsetHeight,
	}

	return { slot, photo, stage, clip, rest }
}

/** Writes the styles of `frame` on the slot and on the photo. @internal */
export function paintFrame({ slot, photo, clip, rest }: LightboxLayout, frame: LightboxFrame) {
	const transforms = frameTransforms(frame, clip, rest)

	slot.style.transform = transforms.slot

	slot.style.borderRadius = slotRadius(frame, clip)

	photo.style.transform = transforms.photo
}

/** The frame that the slot and the photo paint now (see `paintedFrame`). @internal */
export function readFrame({ slot, photo, clip, rest }: LightboxLayout): LightboxFrame {
	const style = getComputedStyle(slot)

	return paintedFrame(
		style.transform,
		getComputedStyle(photo).transform,
		clip,
		rest,
		style.borderTopLeftRadius,
	)
}

/** The view of the photo in `frame`, from its place at rest. @internal */
export function frameView({ photo }: LightboxFrame, rest: LightboxBox): LightboxView {
	return { x: photo.x - rest.x, y: photo.y - rest.y, scale: photo.scale }
}

/** The radius follower of each slot that a flight moves (see `followRadius`). */
const radiusFollowers = new WeakMap<HTMLElement, () => void>()

/** Stops the radius follower of `slot`, so that no frame writes its radius again. @internal */
export function stopRadius(slot: HTMLElement) {
	radiusFollowers.get(slot)?.()
}

/**
 * The time of `tween`, the tween of the transform of `slot`, that the slot
 * paints now, in seconds.
 *
 * Where it can, Motion runs the tween as a native animation. It then gives the
 * time of the tween by the clock of its own frame. That clock comes later than
 * the document timeline that the browser paints from. Thus the native
 * animation of the slot gives the time. When Motion runs the tween on the main
 * thread, the slot has no native animation, and the tween writes the transform
 * of its own time.
 */
function paintedTime(slot: HTMLElement, tween: AnimationPlaybackControls): number {
	const native = slot
		.getAnimations()
		.find((animation) => !(animation instanceof CSSTransition || animation instanceof CSSAnimation))

	const time = native?.currentTime

	return typeof time === 'number' ? time / 1000 : tween.time
}

/**
 * Writes the radius of `slot` in each frame of `tween`, the tween of its
 * transform. The browser does not tween a radius off the main thread. Thus the
 * radius reads the time that the transform paints (see {@link paintedTime}),
 * and each frame paints the radius of its transform, also while a tween is
 * held. A time before the start paints the first step. The landing of the tween writes the
 * last radius. A new flight of the slot, or `stopRadius`, stops the follower,
 * so a tween that stops before its end writes no radius after the stop. When
 * the radius does not change, nothing follows the tween.
 *
 * @param duration - The length of the tween, in seconds.
 * @param radiusAt - The `border-radius` of the slot at a progress from 0 to 1.
 */
function followRadius(
	slot: HTMLElement,
	tween: AnimationPlaybackControls,
	duration: number,
	radiusAt: (progress: number) => string,
) {
	stopRadius(slot)

	if (radiusAt(0) === radiusAt(1)) return

	const write = () => {
		const progress = paintedTime(slot, tween) / duration

		slot.style.borderRadius = radiusAt(clamp(progress, 0, 1))
	}

	const stop = () => {
		cancelFrame(write)

		if (radiusFollowers.get(slot) === stop) radiusFollowers.delete(slot)
	}

	radiusFollowers.set(slot, stop)

	frame.render(write, true)

	tween.finished.then(() => {
		if (radiusFollowers.get(slot) !== stop) return

		stop()

		slot.style.borderRadius = radiusAt(1)
	})
}

/** A box inset by the scroll padding in `style`, the edges that sticky bars cover. */
function paddedBox(box: LightboxBox, style: CSSStyleDeclaration): LightboxBox {
	const top = Number.parseFloat(style.scrollPaddingTop) || 0

	const right = Number.parseFloat(style.scrollPaddingRight) || 0

	const bottom = Number.parseFloat(style.scrollPaddingBottom) || 0

	const left = Number.parseFloat(style.scrollPaddingLeft) || 0

	return {
		x: box.x + left,
		y: box.y + top,
		width: box.width - left - right,
		height: box.height - top - bottom,
	}
}

/**
 * The part of a box that an element with `style` lets show: its padding box on
 * each axis that it clips, less its scroll padding. On an axis that it does not
 * clip, the box stays whole.
 */
function measureClip(box: LightboxBox, element: HTMLElement, style: CSSStyleDeclaration) {
	const rect = element.getBoundingClientRect()

	const port = paddedBox(
		{
			x: rect.x + element.clientLeft,
			y: rect.y + element.clientTop,
			width: element.clientWidth,
			height: element.clientHeight,
		},
		style,
	)

	const clipsX = style.overflowX !== 'visible'

	const clipsY = style.overflowY !== 'visible'

	return getOverlap(box, {
		x: clipsX ? port.x : box.x,
		y: clipsY ? port.y : box.y,
		width: clipsX ? port.width : box.width,
		height: clipsY ? port.height : box.height,
	})
}

/**
 * The part of a thumbnail that the reader sees, or `undefined` when the reader
 * sees none of it. Each ancestor that clips its overflow cuts the box, and so
 * does the viewport. The scroll padding of each one cuts the edges that its
 * sticky bars cover. A fixed ancestor ends the walk, because the boxes above it
 * do not clip it.
 *
 * The walk stops below the body. The body and the root give their overflow to
 * the viewport, and the scroll padding of the root is the scroll padding of the
 * viewport.
 */
function shownPart(thumbnail: HTMLElement, box: LightboxBox): LightboxBox | undefined {
	const { body, documentElement: root } = thumbnail.ownerDocument

	let shown: LightboxBox | undefined = box

	for (let element = thumbnail.parentElement; shown && element && element !== body; ) {
		const style = getComputedStyle(element)

		if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
			shown = measureClip(shown, element, style)
		}

		element = style.position === 'fixed' ? null : element.parentElement
	}

	const viewport = { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight }

	return shown && getOverlap(shown, paddedBox(viewport, getComputedStyle(root)))
}

/**
 * The frame of the photo with the box `rest` over `thumbnail` (see
 * `raisedFrame`), or `undefined` when the reader sees no part of the thumbnail.
 * @internal
 */
export function thumbnailFrame(
	thumbnail: HTMLElement,
	rest: LightboxBox,
): LightboxFrame | undefined {
	const box = thumbnail.getBoundingClientRect()

	const shown = shownPart(thumbnail, box)

	if (!shown) return undefined

	const radius = Number.parseFloat(getComputedStyle(thumbnail).borderTopLeftRadius) || 0

	return raisedFrame(box, rest, shown, radius)
}

/**
 * Plays the flight of the photo from `from` to `to`, and gives its tweens.
 *
 * The slot of the photo is the clip (see `frameTransforms`), so a flight moves
 * the photo only with `transform`. The browser moves the painted photo off the
 * main thread, and it does not paint the photo again in each frame. The radius
 * of the clip is the `border-radius` of the slot (see `slotRadius`). It follows
 * the time that the tween of the slot paints (see `followRadius`), so the two
 * do not drift apart.
 *
 * The transform origin of the photo and of its slot must be the top left corner. That of
 * the edge is the same corner of the photo.
 *
 * @param followers - The edge and the content, which stay with the photo (see `followTransforms`).
 * @internal
 */
export function fly(
	{ slot, photo, clip, rest }: LightboxLayout,
	from: LightboxFrame,
	to: LightboxFrame,
	followers: readonly (HTMLElement | null)[],
): AnimationPlaybackControls[] {
	const at = (progress: number) => mixFrames(from, to, easeOut(progress))

	const frames = Array.from({ length: FLIGHT_STEPS + 1 }, (_, step) => at(step / FLIGHT_STEPS))

	const steps = frames.map((sample) => frameTransforms(sample, clip, rest))

	// The steps carry the curve of `motion.raise`, so the tween between them is straight.
	const options = { duration: k.motion.raise.duration, ease: 'linear' } as const

	const slotTween = animate(slot, { transform: steps.map((step) => step.slot) }, options)

	followRadius(slot, slotTween, options.duration, (progress) => slotRadius(at(progress), clip))

	const photoTween = animate(photo, { transform: steps.map((step) => step.photo) }, options)

	const follows = frames.map((sample) => followTransforms(frameView(sample, rest), rest.height))

	const followTweens = followers.flatMap((element, part) =>
		element
			? [animate(element, { transform: follows.map((follow) => follow[part] ?? '') }, options)]
			: [],
	)

	return [slotTween, photoTween, ...followTweens]
}
