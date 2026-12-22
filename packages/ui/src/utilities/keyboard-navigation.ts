import type { Orientation } from '../types/orientation'
import { clamp } from './clamp'

/**
 * Navigation mode for {@link nextIndexForKey}: 2D grid when `cols` is set, else
 * single-axis along `orientation`.
 *
 * @internal
 */
export type NavigationConfig = {
	/** Column count for 2D grid navigation. Omit for single-axis mode. */
	cols?: number
	/** Axis for 1D navigation. Ignored when `cols` is set. */
	orientation?: Orientation
}

/**
 * Whether a key is one of the four arrow keys. The test does not depend on the
 * direction of the layout.
 *
 * @internal
 */
export function isArrowKey(key: string): boolean {
	return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown'
}

/**
 * Whether a key is Enter or Space, the keys that activate a button, an option,
 * or the item under a cursor.
 *
 * @internal
 */
export function isActivationKey(key: string): boolean {
	return key === 'Enter' || key === ' '
}

/**
 * Whether `event` is an auto-repeat of Enter or Space. A held key repeats, and
 * a key that moves the focus sends its repeats to the element that takes it. An
 * element that toggles, chooses, or removes on these keys acts once for each
 * press, so it cancels the repeats and does nothing.
 *
 * @internal
 */
export function isHeldActivation(event: { key: string; repeat: boolean }): boolean {
	return event.repeat && isActivationKey(event.key)
}

/** Cross-axis arrow delta for an orientation: the pair the main axis doesn't use. @internal */
export function crossAxisDelta(key: string, orientation: Orientation): number | null {
	return orientation === 'vertical'
		? arrowDelta(key, 'ArrowRight', 'ArrowLeft')
		: arrowDelta(key, 'ArrowDown', 'ArrowUp')
}

/** `1` for the `forward` key, `-1` for `back`, else null. @internal */
function arrowDelta(key: string, forward: string, back: string): number | null {
	if (key === forward) return 1

	return key === back ? -1 : null
}

/**
 * Next roving index for a key press, or null if unhandled.
 * An index of -1 means nothing is active; a forward key lands on the first item, back on the last.
 * Indices wrap at both ends.
 */
export function nextIndexForKey(
	key: string,
	currentIndex: number,
	itemCount: number,
	config: NavigationConfig = {},
): number | null {
	if (itemCount === 0) return null

	if (key === 'Home') return 0

	if (key === 'End') return itemCount - 1

	return config.cols === undefined
		? nextIndexLinear(key, currentIndex, itemCount, config.orientation ?? 'vertical')
		: nextIndexGrid(key, currentIndex, itemCount, config.cols)
}

/**
 * Whether a key is PageUp or PageDown.
 *
 * @internal
 */
export function isPageKey(key: string): boolean {
	return key === 'PageUp' || key === 'PageDown'
}

/**
 * The rows that a PageUp or a PageDown moves: the rows that fit in the
 * scrollport, less one row. The row that stays in view gives the reader the
 * context of the move. A move is at least one row.
 *
 * @param viewport - The height of the scrollport, in px.
 * @param rowHeight - The height of one row, in px.
 * @param fallback - The rows to move when a height is 0. A list with no
 * scroller, or a layout that is not measured, such as jsdom, has no height.
 * @internal
 */
export function pageRows(viewport: number, rowHeight: number, fallback: number): number {
	if (viewport <= 0 || rowHeight <= 0) return fallback

	return Math.max(1, Math.floor(viewport / rowHeight) - 1)
}

/**
 * The index that a PageUp or a PageDown moves to, or null for a different key.
 * A page stops at the first and at the last item, and does not wrap. An index
 * of -1 means that no item is active: PageDown then goes to the first item, and
 * PageUp to the last, as the arrow keys do.
 *
 * @param page - The rows that one page moves ({@link pageRows}).
 * @internal
 */
export function pageIndexForKey(
	key: string,
	currentIndex: number,
	itemCount: number,
	page: number,
): number | null {
	if (itemCount === 0 || !isPageKey(key)) return null

	const down = key === 'PageDown'

	if (currentIndex === -1) return down ? 0 : itemCount - 1

	return clamp(currentIndex + (down ? page : -page), 0, itemCount - 1)
}

/** Wraps `index` into `[0, count)`. */
export function wrap(index: number, count: number): number {
	return ((index % count) + count) % count
}

function nextIndexLinear(
	key: string,
	currentIndex: number,
	itemCount: number,
	orientation: Orientation,
): number | null {
	const delta =
		orientation === 'vertical'
			? arrowDelta(key, 'ArrowDown', 'ArrowUp')
			: arrowDelta(key, 'ArrowRight', 'ArrowLeft')

	if (delta === null) return null

	if (currentIndex === -1) return delta === 1 ? 0 : itemCount - 1

	return wrap(currentIndex + delta, itemCount)
}

function nextIndexGrid(
	key: string,
	currentIndex: number,
	itemCount: number,
	cols: number,
): number | null {
	if (currentIndex === -1) {
		if (key === 'ArrowRight' || key === 'ArrowDown') return 0

		if (key === 'ArrowLeft' || key === 'ArrowUp') return itemCount - 1

		return null
	}

	switch (key) {
		case 'ArrowRight':
			return wrap(currentIndex + 1, itemCount)
		case 'ArrowLeft':
			return wrap(currentIndex - 1, itemCount)
		case 'ArrowDown':
			return currentIndex + cols < itemCount ? currentIndex + cols : currentIndex % cols
		case 'ArrowUp': {
			if (currentIndex - cols >= 0) return currentIndex - cols

			// Wrap to the bottommost item in the same column. Columns past the
			// last row's fill land one row up.
			const col = currentIndex % cols

			const lastRowFill = itemCount % cols || cols

			const bottomRowStart = itemCount - lastRowFill

			return col < lastRowFill ? bottomRowStart + col : bottomRowStart - cols + col
		}
		default:
			return null
	}
}
