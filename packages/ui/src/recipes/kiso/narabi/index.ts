/**
 * Narabi (並び): arrangement. Ordering, positioning, and slot
 * relationships between siblings. One file per concern; this barrel
 * assembles the named bundle that every kata reads.
 */

import { field } from './field'
import { fit } from './fit'
import { flex } from './flex'
import { item } from './item'
import { nest } from './nest'
import { offcanvas } from './offcanvas'
import { overscroll } from './overscroll'
import { touch } from './touch'

export const narabi = {
	field,
	item,
	flex,
	/** The height fit of a capped panel: the wrapper, a column, and the scroll region. */
	fit,
	offcanvas,
	/** The scroll chain of a scroller of an overlay or of chrome. */
	overscroll,
	/** The geometry of a tree that indents each level under a mark column. */
	nest,
	/** The touch gaps and the touch pitch of a container whose hosts touch. */
	touch,
} as const
