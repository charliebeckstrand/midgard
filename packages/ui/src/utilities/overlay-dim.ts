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

/** Creates the dim of an overlay that paints a scrim. @internal */
export function createScrimDim(scrim: HTMLElement): OverlayDim {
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
				shares.map((share) => ({ opacity: share })),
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
