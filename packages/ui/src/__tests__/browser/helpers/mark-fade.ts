/** The two marks of a dissolve: the mark of the current item, and the copy of the mark that left. */
export type MarkFade = { mark: HTMLElement | null; copy: HTMLElement | null }

/** The mark of the page, and the copy of a mark that fades out at the item that it left. */
export function readFade(): MarkFade {
	return {
		mark: document.querySelector<HTMLElement>('[data-slot="mark"]'),
		copy: document.querySelector<HTMLElement>('[data-slot="mark-fade"]'),
	}
}

/** The alpha of a computed color, such as `rgba(255, 255, 255, 0.5)` or `oklch(0.5 0.1 250 / 0.5)`. */
export function alpha(color: string): number {
	const match = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color) ?? /\/\s*([\d.]+)\)$/.exec(color)

	return match?.[1] === undefined ? 1 : Number(match[1])
}

/** The alpha of the background of `element`. */
export function fillAlpha(element: Element): number {
	return alpha(getComputedStyle(element).backgroundColor)
}

/**
 * Presses `target` with a click of a script, which counts as an input of the
 * reader (`lastInputEvent`), and pauses each animation of the page in the same
 * task, so a slow frame cannot end a fade before the case reads it.
 *
 * @returns The animations of the page on the timeline of the document,
 * paused. A scroll-driven animation, such as the fade of a scroll edge, has
 * no time, so it is not in the list.
 */
export async function pressAndPause(target: HTMLElement): Promise<Animation[]> {
	target.click()

	// React commits the update of a discrete event before the next task.
	await Promise.resolve()

	const animations = document
		.getAnimations()
		.filter((animation) => animation.timeline === document.timeline)

	for (const animation of animations) animation.pause()

	return animations
}

/** The animations of `element` among `animations`. */
export function animationsOn(animations: Animation[], element: Element | null): Animation[] {
	return animations.filter(
		(animation) =>
			animation.effect instanceof KeyframeEffect && animation.effect.target === element,
	)
}

/** The animation of `element` among `animations`. */
export function findAnimation(animations: Animation[], element: Element | null): Animation {
	const [found] = animationsOn(animations, element)

	if (found === undefined) throw new Error('No animation on the element')

	return found
}

/** A 2D context of one pixel, to read each color in one form. */
const paint = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext(
	'2d',
	{
		willReadFrequently: true,
	},
)

/**
 * `color` as the sRGB bytes of a pixel that a canvas paints with it, so that
 * two forms of one color are equal: a computed color in `oklch()`, and the
 * same color at the end of an animation in `oklab()`.
 */
export function toSrgb(color: string): string {
	if (paint === null) throw new Error('No 2D canvas')

	paint.clearRect(0, 0, 1, 1)

	paint.fillStyle = color

	paint.fillRect(0, 0, 1, 1)

	return paint.getImageData(0, 0, 1, 1).data.join(',')
}
