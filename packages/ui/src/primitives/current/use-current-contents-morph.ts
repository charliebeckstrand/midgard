'use client'

import type { AnimationPlaybackControls } from 'motion'
import type { RefObject } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { travelHeight } from '../../hooks/travel-height'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { k } from '../../recipes/kata/current'
import type { BorderBox } from '../../utilities/measure-box'
import { measureBox } from '../../utilities/measure-box'
import type { MotionHeightHost } from '../motion/context'
import { useMotionHeightHost } from '../motion/context'
import type { CurrentAnimation } from './context'

/** The tallest tracked panel: the container's morph target. */
function tallest(boxes: Map<Element, BorderBox>): number {
	let max = 0

	for (const box of boxes.values()) max = Math.max(max, box.block)

	return max
}

/**
 * Folds a batch of observer entries into the tracked boxes and classifies the
 * change:
 *
 * - `reflow`, when any panel's width moved: the container is being resized, and
 *   height follows through layout;
 * - `discrete`, when a panel's height moved on its own.
 *
 * A target's first delivery is its baseline, not a change.
 */
function classifyEntries(
	boxes: Map<Element, BorderBox>,
	entries: ResizeObserverEntry[],
): { discrete: boolean; reflow: boolean } {
	let discrete = false

	let reflow = false

	for (const entry of entries) {
		const next = measureBox(entry.target, entry.borderBoxSize?.[0])

		const prev = boxes.get(entry.target)

		boxes.set(entry.target, next)

		if (!prev) continue

		if (next.inline !== prev.inline) reflow = true
		else if (next.block !== prev.block) discrete = true
	}

	return { discrete, reflow }
}

/**
 * Discrete height morphs for an animating current-panel container. At rest the
 * container holds `height: auto`. A window drag couples every panel height
 * change to a width change. Such a drag reflows through CSS, with no observer
 * state and no re-render at all. Only a discrete height change morphs: the
 * `data-current` set swapping (a panel switch) or a panel growing at constant
 * width (content expanding in place). A switch to or from no current panel (a
 * controlled `null`) morphs too. The morph pins the container at its
 * current height before the frame paints. It then tweens the inline style
 * straight to the target, all outside React. A render must never own the
 * in-flight height. A re-render would stamp the resting value back over the pin,
 * and snap the box before the tween starts. A completed tween (or a
 * width-coupled change arriving mid-morph, which cancels it) clears the
 * inline height, handing the box back to `auto` and layout.
 *
 * Reduced motion opts the whole observer out. The container just reflows to
 * each panel switch. The panels swap in place with their fade: the `fade`
 * fades, and the `still` copy of the `slide`.
 *
 * The tween takes the height transition of the animation: the fade tween, or
 * the spring of the slide.
 *
 * A morph moves the height of the container on each frame, so it tells the
 * enclosing height motion host, such as a `fit` Dialog or Drawer. The panel then
 * follows the morph and does not start a travel of its own on top of it. The
 * move ends when the morph lands, or when a width-coupled change or the end of
 * the hook stops it.
 *
 * The container is a height motion host too. Content that moves its own height,
 * such as a Collapse that opens in the panel, already moves on each frame, so
 * the container follows it and starts no morph on top of it. The host passes
 * each such move on to the enclosing host. The exception is a content motion
 * that starts in the morph of a switch. The container then travels on to the
 * height of the content when the morph lands, and again when the content
 * lands, so it does not jump.
 *
 * @returns The host to provide to the content of the container.
 * @internal
 */
export function useCurrentContentsMorph(
	ref: RefObject<HTMLElement | null>,
	animation: CurrentAnimation,
): MotionHeightHost {
	// The tween of `travelHeight` runs outside any MotionConfig; read the OS
	// preference directly and leave the height to layout under reduced motion.
	const readReducedMotion = usePrefersReducedMotionReader()

	const host = useMotionHeightHost()

	// The number of content motions that run now, and what the container does
	// when the last one lands.
	const moves = useRef(0)

	const onRest = useRef<(() => void) | null>(null)

	const contentHost = useMemo<MotionHeightHost>(
		() => ({
			move: () => {
				moves.current += 1

				const endOuter = host?.move()

				let ended = false

				return () => {
					if (ended) return

					ended = true

					moves.current -= 1

					if (moves.current === 0) onRest.current?.()

					endOuter?.()
				}
			},
		}),
		[host],
	)

	useEffect(() => {
		const element = ref.current

		if (!element || animation === false || readReducedMotion()) return

		const transition = k[animation].height

		// Track every `data-current` child's box; the container morphs to the
		// tallest. When the context value is undefined, all panels are
		// `data-current` and stacked.
		const boxes = new Map<Element, BorderBox>()

		// The container's last settled height. At rest the container sits at
		// `height: auto`, so by the time an observer fires it has already reflowed
		// to the incoming height and its live box reads that already-advanced value
		// (`live === to`, which would short-circuit the morph). Animate from this
		// tracked height in that case; mid-morph the container holds an explicit
		// tweening height (`live !== to`), so the live box is still the true visual
		// origin and an interrupted morph continues from where it visually is.
		let prevHeight = element.getBoundingClientRect().height

		let tween: AnimationPlaybackControls | null = null

		// Whether a content motion changed the content height during the tween in
		// flight.
		let moved = false

		// Ends the move that the host holds for the tween in flight, if any.
		let endMove: (() => void) | null = null

		const land = () => {
			endMove?.()

			endMove = null
		}

		// Stops any in-flight tween and rests the box back at `height: auto`. The
		// travel clears the pin itself on arrival; this is the other way out of one:
		// a width-coupled change, or the hook going away.
		const settle = () => {
			tween?.stop()

			tween = null

			moved = false

			element.style.height = ''

			land()
		}

		// Tweens the container to the incoming height. `travelHeight` pins the
		// origin before this frame paints (observer callbacks run after layout and
		// before paint, so nothing in between reaches the screen) and hands the box
		// back to `auto` on completion.
		const morph = (to: number) => {
			// A tween in flight already goes to this height. A new tween would start
			// the ease again, and the box would stall partway. A switch reaches this
			// when the outgoing panel leaves the DOM before the tween ends.
			if (tween && to === prevHeight) return

			const live = element.getBoundingClientRect().height

			const from = live === to ? prevHeight : live

			prevHeight = to

			if (from === to) return

			tween?.stop()

			// A tween that replaces one in flight keeps the move of the first.
			if (endMove === null) endMove = host?.move() ?? null

			tween = travelHeight(element, from, to, transition, () => {
				tween = null

				land()

				if (!moved) return

				// The box travels on from the height it arrived at to the height that a
				// content motion gave the content during the tween.
				moved = false

				measure()

				morph(tallest(boxes))
			})
		}

		const measure = () => {
			for (const child of boxes.keys()) boxes.set(child, measureBox(child))
		}

		// A content motion lands after the frame that writes its last height, and
		// before the observer delivers that frame. The container takes the arrived
		// height as its rest, so the delivery finds no change to morph. With a tween
		// in flight, that delivery replaces the tween with one to the last height.
		onRest.current = () => {
			if (tween) return

			measure()

			prevHeight = tallest(boxes)
		}

		const resizeObserver = new ResizeObserver((entries) => {
			const { discrete, reflow } = classifyEntries(boxes, entries)

			// A height-only change at constant width is content moving on its own:
			// morph to it. Anything width-coupled is the container reflowing; `auto`
			// already tracks it, so an in-flight morph stops steering instead.
			if (reflow) {
				// Stop steering any in-flight morph, then record the reflowed height so
				// a following discrete morph animates from it. The box holds the pin of
				// the morph until it settles.
				settle()

				prevHeight = element.getBoundingClientRect().height
			} else if (discrete && moves.current === 0) morph(tallest(boxes))
			// The content moves its own height on each frame, so the box at `auto`
			// already follows it. If a tween in flight lands before the content does, it
			// reads the change then.
			else if (discrete && tween) moved = true
			else if (discrete) prevHeight = tallest(boxes)
		})

		// Whether the first scan has run. The first scan takes the baseline and
		// does not morph. The set of boxes cannot tell this: a controlled
		// `value={null}` empties it, and the switch after it must still morph.
		let primed = false

		// (Re)collects the observed panels. A change in the `data-current` set is
		// itself a discrete height change (the panel switch), so it morphs from
		// the container's height to the incoming panel's, measured before this
		// frame paints.
		const observe = () => {
			resizeObserver.disconnect()

			boxes.clear()

			for (const child of element.children) {
				if (!child.hasAttribute('data-current')) continue

				resizeObserver.observe(child)

				boxes.set(child, measureBox(child))
			}

			if (primed) morph(tallest(boxes))

			primed = true
		}

		observe()

		// The observed set is always a subset of `element.children` (`observe`
		// scans only direct children), so just two mutations can change it: the
		// container's own child list, and a direct child's `data-current` flip.
		// Split scopes keep deep subtree churn (content re-rendering inside a
		// panel) from re-running `observe` and its forced-layout re-measure: the
		// child-list scope omits `subtree`, and the attribute scope (which needs
		// `subtree`, because child attributes are unobservable without it) filters
		// to `data-current` plus a direct-child check that drops stamps from nested
		// widgets.
		const childListObserver = new MutationObserver(observe)

		childListObserver.observe(element, { childList: true })

		const currentObserver = new MutationObserver((records) => {
			if (records.some((record) => record.target.parentElement === element)) observe()
		})

		currentObserver.observe(element, {
			attributes: true,
			subtree: true,
			attributeFilter: ['data-current'],
		})

		return () => {
			onRest.current = null

			settle()

			resizeObserver.disconnect()

			childListObserver.disconnect()

			currentObserver.disconnect()
		}
	}, [ref, animation, readReducedMotion, host])

	return contentHost
}
