/**
 * The `lightbox-beside` Tailwind variant. `ui/tailwind.css` loads this plugin with
 * `@plugin`.
 *
 * The variant applies on a screen where the aside of a `Lightbox` is beside the photo:
 * a wide one, and a short one that is not narrow, such as a phone on its side. On any other
 * screen the aside is under the photo, and `not-lightbox-beside` applies.
 */

import type { PluginCreator } from 'tailwindcss/plugin'

/**
 * The media query of the variant, which `useLightboxBeside` also reads. It is one condition with
 * an `or`, and not a list, because Tailwind makes no `not-lightbox-beside` from a list.
 */
export const BESIDE_QUERY = '((min-width: 56rem) or ((max-height: 500px) and (min-width: 34rem)))'

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addVariant }) => {
	addVariant('lightbox-beside', { [`@media ${BESIDE_QUERY}`]: { '@slot': {} } })
}
