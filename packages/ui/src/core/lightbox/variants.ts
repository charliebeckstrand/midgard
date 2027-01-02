/**
 * The `lightbox-beside` Tailwind variant. `ui/tailwind.css` loads this plugin with
 * `@plugin`.
 *
 * The variant applies on a screen where the aside of a `Lightbox` is beside the photo:
 * a wide one, and a short one that is not narrow, such as a phone on its side. On any other
 * screen the aside is under the photo.
 */

import type { PluginCreator } from 'tailwindcss/plugin'

const QUERY = '@media (min-width: 56rem), (max-height: 500px) and (min-width: 34rem)'

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addVariant }) => {
	addVariant('lightbox-beside', { [QUERY]: { '@slot': {} } })
}
