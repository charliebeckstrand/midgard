import { mix } from 'motion'
import type { Playing } from './motion-clock'
import { play } from './motion-clock'

/**
 * The dim under an overlay, which its panel moves. A share of 1 is the whole
 * dim, and 0 is none.
 *
 * @internal
 */
export type OverlayDim = {
	/**
	 * Shows the dim at `share`. A viewport backdrop changes its fill and blur.
	 * A scrim in a container changes its opacity.
	 */
	hold: (share: number) => void
	/** Takes the dim through `shares`, at even steps over `duration` ms. It then stays at the last share. */
	travel: (shares: readonly number[], duration: number) => void
	/** Shows the whole dim, and lets its layer go. */
	rest: () => void
}

/**
 * Match the blur of the page during a slide or a swipe. A change of opacity alone
 * shows the sharp page through a copy with the full blur. Read the color
 * and blur from the recipe so the fill follows the mode of the reader.
 */
function backdropPaint(scrim: HTMLElement) {
	const { backgroundColor, backdropFilter } = getComputedStyle(scrim)

	const blur = backdropFilter === 'none' ? null : mix('blur(0px)', backdropFilter)

	return (share: number) => ({
		backgroundColor: `color-mix(in srgb, ${backgroundColor} ${share * 100}%, transparent)`,
		backdropFilter: blur?.(share) ?? 'none',
	})
}

/** Creates the dim of an overlay that paints a scrim. @internal */
export function createScrimDim(scrim: HTMLElement, viewport = false): OverlayDim {
	const { style } = scrim

	let playing: Playing | null = null

	// Read the recipe once per gesture or slide. At rest the recipe takes
	// over again, so a change of the surface or color mode applies at once.
	let paint: ReturnType<typeof backdropPaint> | undefined

	function hold(share: number) {
		playing?.cancel()

		playing = null

		if (viewport) {
			paint ??= backdropPaint(scrim)
			Object.assign(style, paint(share))
		} else {
			style.opacity = String(share)
			style.willChange = 'opacity'
		}
	}

	return {
		hold,
		travel: (shares, duration) => {
			hold(shares.at(-1) ?? 1)

			const frames = paint ? shares.map(paint) : shares.map((share) => ({ opacity: share }))

			playing = play(scrim, frames, duration)
		},
		rest: () => {
			playing?.cancel()
			playing = null

			if (viewport) {
				paint = undefined
				style.backgroundColor = ''
				style.backdropFilter = ''
			} else {
				style.opacity = ''
				style.willChange = ''
			}
		},
	}
}
