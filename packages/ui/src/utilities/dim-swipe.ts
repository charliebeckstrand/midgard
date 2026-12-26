import { mix } from 'motion'
import { HELD_DIM_ATTRIBUTE, PAGE_DIM_SHARE } from '../core/overlay/base'
import { forceStyleFlush } from './force-style-flush'

/** Writes the share of the dim that a swipe leaves on `element`, or takes it off with `null`. @internal */
export function writeDimShare(element: Element, share: number | null) {
	// An SVG element has a style too, and it can be in another window.
	const { style } = element as Element & ElementCSSInlineStyle

	element.toggleAttribute(HELD_DIM_ATTRIBUTE, share !== null)

	if (share === null) style.removeProperty(PAGE_DIM_SHARE)
	else style.setProperty(PAGE_DIM_SHARE, String(share))
}

/** The part of a dim that a swipe on the panel of its overlay moves. @internal */
export type DimSwipe = {
	/** Holds the dim at `share` of its strength: 1 for the whole dim, and 0 for none. */
	hold: (share: number) => void
	/**
	 * Takes the dim through `shares`, at even steps over `duration` ms. The dim
	 * stays at the last share. At 1, the swipe then lets the dim go.
	 */
	travel: (shares: readonly number[], duration: number) => void
}

/** The ends of a travel that come from the overlay, and not from the swipe. @internal */
type DimSwipeEnds = {
	/** Ends a travel where it is, and lets the dim go. */
	stop: () => void
	/** Ends a travel to the whole dim in the same way. A travel to clear goes on. */
	endReturn: () => void
}

/**
 * Creates the swipe of the dim that `elements` paint. `write` gives them the share.
 * The travel animates `property`. The `filter` of the page runs in the animation
 * engine of the browser. Thus it keeps its frames, in step with the panel, while
 * React renders the close.
 *
 * @internal
 */
export function createDimSwipe(
	elements: readonly Element[],
	property: 'filter' | typeof PAGE_DIM_SHARE,
	write: (share: number | null) => void,
): DimSwipe & DimSwipeEnds {
	let running: { animations: Animation[]; shares: readonly number[] } | null = null

	/** Ends a travel, and writes the share. */
	function put(share: number | null) {
		for (const animation of running?.animations ?? []) animation.cancel()

		running = null

		write(share)
	}

	/**
	 * Lets the dim go at `share`, and the filter fades from there. The flush puts the
	 * share in place first, because Chromium starts no transition of a property in the
	 * change that ends an animation of it. From the whole dim, there is no fade.
	 */
	function letGo(share: number) {
		put(share)

		forceStyleFlush()

		write(null)
	}

	function stop() {
		if (!running) return

		const { animations, shares } = running

		const progress = animations[0]?.effect?.getComputedTiming().progress ?? 1

		const step = progress * (shares.length - 1)

		const before = shares[Math.floor(step)] ?? 1

		const after = shares[Math.ceil(step)] ?? 1

		letGo(mix(before, after)(step % 1))
	}

	const readValues = () =>
		elements.map((element) => getComputedStyle(element).getPropertyValue(property))

	return {
		stop,
		endReturn: () => {
			if (running?.shares.at(-1) === 1) stop()
		},
		hold: put,
		travel: (shares, duration) => {
			const first = shares[0] ?? 1

			const last = shares.at(-1) ?? 1

			put(first)

			const from = readValues()

			put(last)

			const to = readValues()

			const animations: Animation[] = []

			for (const [index, element] of elements.entries()) {
				const start = from[index] ?? ''

				const end = to[index] ?? ''

				// An element that another overlay dims does not change.
				if (start === end) continue

				const step = mix(start, end)

				// The last share is in place, so the dim stays there after the travel.
				animations.push(
					element.animate(
						shares.map((share) => ({ [property]: step((share - first) / (last - first)) })),
						{ duration },
					),
				)
			}

			running = { animations, shares }

			if (last !== 1) return

			const [animation] = animations

			if (animation) animation.onfinish = () => letGo(1)
			else letGo(1)
		},
	}
}

/** Creates the swipe of the dim of an overlay that paints a scrim, its backdrop. @internal */
export function createScrimSwipe(scrim: HTMLElement): DimSwipe {
	return createDimSwipe([scrim], PAGE_DIM_SHARE, (share) => writeDimShare(scrim, share))
}
