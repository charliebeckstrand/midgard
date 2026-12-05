import { k } from '../../recipes/kata/mark'
import { clamp } from '../../utilities/clamp'

/** The slot of the copy of a mark that fades out, so that a query of the marks of a host does not find it. */
const COPY_SLOT = 'mark-fade'

/** Each color function of a computed value, such as the color of a shadow. */
const COLOR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g

/** The fade of an element that dissolves: a mark that fades in, or a copy that fades out (`out`). */
type Fade = { animation: Animation; out: boolean }

/** The fade of each element that dissolves. */
const fades = new WeakMap<Element, Fade>()

/** The copy that fades out in each item. */
const copies = new WeakMap<Element, HTMLElement>()

/** The fade of the ink of each label that a dissolve crosses. */
const inks = new WeakMap<Element, Animation>()

/**
 * The part of a mark to fade from: the mark, its item, the node after it in
 * its item, and how much of its color it showed (`shownColor`).
 *
 * @internal
 */
export type DissolveStart = { marker: Element; item: Element; next: Node | null; shown: number }

/**
 * How much of its color `element` shows now, as the time in ms of a fade in
 * that shows as much: 0 shows no color, and `k.dissolve.duration` shows all of
 * it. An element with no fade shows all of its color. The curve of the fade is
 * symmetric, so a fade out at a time shows as much as a fade in at the rest of
 * the duration.
 *
 * @internal
 */
export function shownColor(element: Element): number {
	const { duration } = k.dissolve

	const fade = fades.get(element)

	if (fade === undefined) return duration

	const { animation, out } = fade

	const time =
		animation.playState === 'finished'
			? duration
			: clamp(Number(animation.currentTime ?? 0), 0, duration)

	return out ? duration - time : time
}

/**
 * The keyframe of `element` with no color: its background, its border, its
 * outline, and the color of each shadow are `transparent`. Only the colors
 * change, so the shape of the element stays (CONVENTIONS §5.14).
 */
function clearKeyframe(element: Element): Keyframe {
	const shadow = getComputedStyle(element).boxShadow

	return {
		backgroundColor: 'transparent',
		borderColor: 'transparent',
		outlineColor: 'transparent',
		...(shadow === 'none' ? {} : { boxShadow: shadow.replace(COLOR_FUNCTION, 'transparent') }),
	}
}

/** Removes `copy`, the copy that fades out in `item`. */
function removeCopy(item: Element, copy: HTMLElement): void {
	copy.remove()

	fades.delete(copy)

	if (copies.get(item) === copy) copies.delete(item)
}

/**
 * Puts a copy of the mark of `start` at its place in its item, and fades the
 * color of the copy out from the color that the mark showed. The copy is
 * inert: it takes no press, and it has no content. It goes away when its fade
 * ends.
 */
function fadeOutCopy({ marker, item, next, shown }: DissolveStart): void {
	const prev = copies.get(item)

	if (prev !== undefined) removeCopy(item, prev)

	if (shown <= 0) return

	const copy = marker.cloneNode(false) as HTMLElement

	copy.dataset.slot = COPY_SLOT

	copy.removeAttribute('style')

	copy.removeAttribute('data-traveling')

	copy.removeAttribute('id')

	item.insertBefore(copy, next?.parentNode === item ? next : null)

	// The copy keeps its last keyframe until it goes, so it does not paint its
	// full color for a frame before the finish event.
	const animation = copy.animate([{ offset: 1, ...clearKeyframe(copy) }], {
		...k.dissolve,
		fill: 'forwards',
	})

	animation.currentTime = k.dissolve.duration - shown

	animation.onfinish = () => removeCopy(item, copy)

	fades.set(copy, { animation, out: true })

	copies.set(item, copy)
}

/**
 * Fades the ink of each label of the scope `scope` in `item` with the mark of
 * the item, which shows `shown` of its color (`shownColor`). A label takes its
 * ink on the mark from `data-marked` (`useMarkLabel`), so the fade starts from
 * the ink of the label with the other state of `data-marked`. Thus the ink
 * changes with the fill under it, and a white label on a dark fill does not
 * show on a fill that is not there yet.
 */
function fadeInk(item: Element, scope: string, shown: number): void {
	const labels = item.querySelectorAll<HTMLElement>(`[data-mark-ink="${CSS.escape(scope)}"]`)

	for (const label of labels) {
		inks.get(label)?.cancel()

		inks.delete(label)

		const marked = label.hasAttribute('data-marked')

		const time = marked ? shown : k.dissolve.duration - shown

		if (time >= k.dissolve.duration) continue

		const ink = getComputedStyle(label).color

		label.toggleAttribute('data-marked', !marked)

		const from = getComputedStyle(label).color

		label.toggleAttribute('data-marked', marked)

		if (from === ink) continue

		const animation = label.animate([{ offset: 0, color: from }], k.dissolve)

		animation.currentTime = time

		animation.onfinish = () => inks.delete(label)

		inks.set(label, animation)
	}
}

/**
 * Dissolves the mark of `start` into `marker`: the mark that left fades its
 * color out at its item, while `marker` fades its color in at its item
 * (`k.dissolve`). No mark moves.
 *
 * A mark that arrives at an item where a copy still fades out takes the place
 * of the copy, and fades in from the color that the copy showed. Thus a quick
 * press back turns the dissolve back with no blink. A mark that takes its own
 * start, as under StrictMode, goes on with its fade. In a scope with an `ink`
 * id, the ink of each label in the two items fades with its mark (`fadeInk`),
 * and no label splits.
 *
 * @returns A function that stops the fade of `marker`, or `undefined` when
 * the mark already shows all of its color.
 * @internal
 */
export function dissolveMark(
	marker: HTMLElement,
	start: DissolveStart,
	ink: string | undefined,
): (() => void) | undefined {
	const item = marker.parentElement

	let from = start.shown

	if (start.marker !== marker) {
		if (item === start.item) return undefined

		fadeOutCopy(start)

		if (ink !== undefined) fadeInk(start.item, ink, start.shown)

		const copy = item && copies.get(item)

		from = copy ? shownColor(copy) : 0

		if (item && copy) removeCopy(item, copy)
	}

	if (item && ink !== undefined) fadeInk(item, ink, from)

	if (from >= k.dissolve.duration) return undefined

	const animation = marker.animate([{ offset: 0, ...clearKeyframe(marker) }], k.dissolve)

	animation.currentTime = from

	fades.set(marker, { animation, out: false })

	return () => {
		animation.cancel()

		fades.delete(marker)
	}
}
