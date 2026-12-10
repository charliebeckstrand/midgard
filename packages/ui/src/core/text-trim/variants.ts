/**
 * The `text-trim` Tailwind variant. `ui/tailwind.css` loads this plugin with
 * `@plugin`.
 *
 * The variant applies in a browser that reads the trim of a text box to the
 * cap height and the baseline ({@link TEXT_TRIM}). Chrome 133 and Safari 18.2
 * read it, and Firefox does not. A block container takes it. Do not give it to
 * an inline box: a browser can read the trim and trim only a block container,
 * as Safari 18.2 does, and no CSS query can see that.
 *
 * A browser that does not read the trim keeps the classes with no variant.
 *
 * @fallback text-box until enhanced
 */

import type { PluginCreator } from 'tailwindcss/plugin'

/** The value of `text-box` that trims a text box to the cap height and the baseline. */
const TEXT_TRIM = 'trim-both cap alphabetic'

const QUERY = `@supports (text-box: ${TEXT_TRIM})`

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addVariant }) => {
	addVariant('text-trim', { [QUERY]: { '@slot': {} } })
}
