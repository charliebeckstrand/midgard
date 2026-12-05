/**
 * Kasane (重ね): the layered chrome and the radius scale. The ring
 * utilities of `core/density/utilities.ts` (`px-ring-2`, …) subtract the 1 px
 * outer ring from a spacing stop. A class uses them directly.
 *
 * `travel` is the stacking of a `Mark` while it travels: the group of the
 * items, an item under the content of which the mark paints, and a ring that
 * paints over the items that it crosses.
 *
 * `layers` is the stack of a framed control, as one list: the base ring, the
 * inset fill, the overlay, and the hover, focus, validation, and disabled
 * states. `softLayers` is the stack of a soft control, with a wash in place of
 * the base ring and the inset fill. `rounded` holds the classes of the named
 * radius scale of Tailwind, from `none` to `full`, so `rounded.lg` is
 * `rounded-lg`.
 *
 * A radius that follows density is a stepped `density-rounded-*` class, and
 * its inset fill is a stepped `density-rounded-ring-*` class after `before:`,
 * as `dan.radius` writes them.
 */

import { layers, softLayers } from './layers'
import { rounded } from './rounded'
import { travel } from './travel'

export const kasane = {
	layers,
	softLayers,
	rounded,
	travel,
} as const
