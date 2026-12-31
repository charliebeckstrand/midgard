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
	 * Shows the dim at `share`. A scrim and a filter have a layer of their own, so a
	 * change of the share does not paint them again. The ground of the page has none
	 * (`page-dim.ts`), so a change paints its one color again.
	 */
	hold: (share: number) => void
	/** Takes the dim through `shares`, at even steps over `duration` ms. It then stays at the last share. */
	travel: (shares: readonly number[], duration: number) => void
	/** Shows the whole dim, and lets its layer go. */
	rest: () => void
}

/**
 * Match the blur of the page during the slide. A change of opacity alone
 * shows the sharp page through a copy with the full blur. Read the color
 * and blur from the recipe so the fill follows the mode of the reader.
 */
function openingFrames(scrim: HTMLElement, shares: readonly number[]): Keyframe[] {
	const { backgroundColor, backdropFilter } = getComputedStyle(scrim)

	const blur = backdropFilter === 'none' ? null : mix('blur(0px)', backdropFilter)

	return shares.map((share) => ({
		backgroundColor: `color-mix(in srgb, ${backgroundColor} ${share * 100}%, transparent)`,
		backdropFilter: blur?.(share) ?? 'none',
		opacity: 1,
	}))
}

/** Creates the dim of an overlay that paints a scrim. @internal */
export function createScrimDim(scrim: HTMLElement, deferred = false): OverlayDim {
	const { style } = scrim

	let playing: Playing | null = null

	function hold(share: number) {
		playing?.cancel()

		playing = null

		style.opacity = String(share)

		style.willChange = 'opacity'
	}

	return {
		hold,
		travel: (shares, duration) => {
			hold(shares.at(-1) ?? 1)

			playing = play(
				scrim,
				deferred ? openingFrames(scrim, shares) : shares.map((share) => ({ opacity: share })),
				duration,
			)
		},
		rest: () => {
			hold(1)

			style.opacity = ''

			style.willChange = ''
		},
	}
}
