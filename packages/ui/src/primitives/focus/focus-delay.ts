import { focusDropped } from './focus-dropped'
import { focusFromInput } from './focus-from-input'

/**
 * A focus that waits for an event. Call it when the target is in its place,
 * for example at the end of an animation. `cancel` removes the focus that
 * waits.
 *
 * @internal
 */
export type DelayedFocus = (() => void) & { cancel: () => void }

/** Options for {@link delayFocus}. @internal */
export type DelayFocusOptions = {
	/** The element that holds the focus until the call. */
	from: () => Element | null | undefined
	/**
	 * Whether the focus does not scroll. An element that is not yet in its
	 * place can make the browser scroll to the wrong position.
	 * @defaultValue true
	 */
	preventScroll?: boolean
}

/**
 * Makes a focus that waits for an event, and gives the callback that moves
 * it. The caller gives the callback to the event that tells when the target
 * is in its place: the end of a Motion animation, the promise of `animate`,
 * or a `transitionend`. Thus the focus has no timer, and it moves at the
 * exact end of the animation.
 *
 * These rules apply at the call:
 *
 * - The callback moves the focus one time. A second call, or a call after
 *   `cancel`, does nothing.
 * - The focus moves only while `from` holds it, or while no element holds it
 *   (`focusDropped`). A focus that the reader moved to a different element
 *   stays.
 * - The focus does not move to a target that is absent or not in the
 *   document.
 * - The focus goes through `focusFromInput`, so the focus ring follows the
 *   last input and the target.
 *
 * `delayFocus` reads no element until the call, so a component can make the
 * focus in its render.
 *
 * @example
 * ```ts
 * const land = delayFocus(() => field, { from: () => trigger })
 *
 * animate(panel, { transform: 'none' }).then(land)
 * ```
 *
 * @param target - Gives the element that gets the focus.
 * @param options - The element that holds the focus until the call, and the focus options.
 * @returns The callback that moves the focus, with `cancel`.
 * @internal
 */
export function delayFocus(
	target: () => HTMLElement | null | undefined,
	{ from, preventScroll = true }: DelayFocusOptions,
): DelayedFocus {
	let pending = true

	const cancel = () => {
		pending = false
	}

	const land = () => {
		if (!pending) return

		pending = false

		const element = target()

		if (!element?.isConnected) return

		const doc = element.ownerDocument

		if (doc.activeElement !== from() && !focusDropped(doc)) return

		focusFromInput(element, { preventScroll })
	}

	return Object.assign(land, { cancel })
}
