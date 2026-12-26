/**
 * Hannou (反応): response. Interaction feedback: hover, focus, the roved row,
 * disabled, busy, cursor, drag, and the turn of a disclosure chevron. One file
 * per concern; this barrel assembles the named bundle that every kata reads. The row chrome that composes these
 * tokens is a group (`kumi/item`).
 */

import { active } from './active'
import { busy } from './busy'
import { cursor, grab, press } from './cursor'
import { disabled } from './disabled'
import { drag } from './drag'
import { fg } from './fg'
import { tint } from './tint'
import { turn } from './turn'

export const hannou = {
	/** Disabled / dormant state. */
	disabled,
	/** A part that waits on data: the pulse, or a standing dim under reduced motion. */
	busy,
	/** Cursor feedback: pointer when interactive, not-allowed when disabled, and the default cursor when read-only. */
	cursor,
	/** A surface the reader drags: the grab cursors, and the touch and selection rules a drag needs (`default`), the same rules for a drag that a touch starts with a hold (`hold`), and the look of a drag grip (`grip`). */
	grab,
	/** The touch rule of a surface that a finger drags along one axis: it keeps the pan of the other axis. */
	drag,
	/** A press target: a long press does not select the label or the text of a child. */
	press,
	/** Hover/focus tint and its forms. */
	tint,
	/** Roved-item wash: `data-active` background at the intensity of `tint.base`, for the roved row of the `item` group. */
	active,
	/** Foreground (text-color) feedback on hover / disabled / current / open / expanded. */
	fg,
	/** The quarter turn of a disclosure chevron that carries `data-open`, in the tempo of `collapse`. */
	turn,
} as const
