/**
 * The colors of the focus ring. `ui/tailwind.css` loads this plugin with
 * `@plugin`.
 *
 * Each focus ring paints in `focus-600` on light and `focus-500` on dark
 * (`sen.focus`). The two colors read `--focus-600` and `--focus-500`. The
 * plugin sets them on the root element: blue-600 and blue-500, or the two
 * steps of the hue of the Focus setting, while the root has the class of that
 * hue (`focusRootClass`). It also adds the `focus-halo` variant, which applies
 * while the root has the class of the `'halo'` setting.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { FOCUS_HUES, focusRootClass, ROOT_FOCUS_HALO_CLASS } from './root.ts'

/** The two focus colors of `hue`. */
function colors(hue: string) {
	return { '--focus-600': `var(--color-${hue}-600)`, '--focus-500': `var(--color-${hue}-500)` }
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase, addVariant }) => {
	addBase({
		':root': colors('blue'),
		...Object.fromEntries(FOCUS_HUES.map((hue) => [`:root.${focusRootClass(hue)}`, colors(hue)])),
	})

	addVariant('focus-halo', `&:where(.${ROOT_FOCUS_HALO_CLASS} *)`)
}
