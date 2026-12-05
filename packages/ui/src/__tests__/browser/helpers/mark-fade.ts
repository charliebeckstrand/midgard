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
 * @returns The animations of the page, paused.
 */
export async function pressAndPause(target: HTMLElement): Promise<Animation[]> {
	target.click()

	// React commits the update of a discrete event before the next task.
	await Promise.resolve()

	const animations = document.getAnimations()

	for (const animation of animations) animation.pause()

	return animations
}

/** The animation of `element` among `animations`. */
export function findAnimation(animations: Animation[], element: Element | null): Animation {
	const found = animations.find(
		(animation) =>
			animation.effect instanceof KeyframeEffect && animation.effect.target === element,
	)

	if (found === undefined) throw new Error('No animation on the element')

	return found
}
