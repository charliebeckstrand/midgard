/**
 * Narabi fit: the height fit of a panel with a capped height. The wrapper is a
 * column, so each `min-h-0` item between the wrapper and the scroll region
 * shrinks into the cap, and the scroll region scrolls. For a floating panel,
 * the `fitHeight` option of the floating layer writes the cap on the
 * positioned wrapper when the panel is taller than the space on its side of
 * the trigger. A modal panel (`kumi/panel`) has a cap of its own.
 *
 * Layer: kiso · Concern: capped panel height
 */

import { flex } from './flex'
import { overscroll } from './overscroll'

export const fit = {
	/** The positioned wrapper that gets the max-height. */
	wrapper: flex.col,
	/** An item between the wrapper and the scroll region. */
	column: [flex.col, 'min-h-0'],
	/**
	 * The scroll region. It scrolls on the block axis only. `overflow-y-auto`
	 * alone makes the inline axis `auto` too, and the hit area of a host on the
	 * inline edge (`TouchTarget`) goes past the edge on a coarse pointer. The
	 * reader could then pan the region sideways by those few pixels. Content
	 * that is wider than the region has a scroller of its own (`omote.rail`).
	 */
	scroll: ['min-h-0 overflow-y-auto overflow-x-hidden', overscroll.contain],
} as const
