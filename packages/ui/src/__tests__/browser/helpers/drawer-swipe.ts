import { screen } from '../../helpers'
import { makeFinger } from './finger'
import { sampleMotionFrames } from './motion-frame'

/** The dim in `filter`: 0 for the page as it is, and 0.5 for a flat dim. */
function parseDim(filter: string) {
	const [, brightness] = /brightness\(([\d.]+)\)/.exec(filter) ?? []

	return 1 - Number(brightness ?? 1)
}

/** The dim that `element` paints on itself. */
export const readDim = (element: Element) => parseDim(getComputedStyle(element).filter)

/** The dim that `backdrop` paints on the page under it. */
export const readBackdropDim = (backdrop: Element) =>
	parseDim(getComputedStyle(backdrop).backdropFilter)

/** The dim of `page` in each frame until `ended`. */
export async function sampleDim(page: Element, ended = () => !page.hasAttribute('data-page-dim')) {
	const dims: number[] = []

	await sampleMotionFrames(
		() => {
			dims.push(readDim(page))

			return ended()
		},
		(done) => done,
	)

	return dims
}

/**
 * Pulls the drawer with the title "Swipe" down by `share` of `height`, from the
 * time `at` in ms, and holds it there. `lift` releases it with no speed.
 */
export function pull(share: number, height: number, at = 0) {
	const finger = makeFinger(screen.getByText('Swipe'))

	const end = 112 + height * share

	finger('touchstart', 50, 100, at)

	finger('touchmove', 50, 112, at + 100)

	finger('touchmove', 50, end, at + 200)

	return { finger, lift: () => finger('touchend', 50, end, at + 600) }
}
