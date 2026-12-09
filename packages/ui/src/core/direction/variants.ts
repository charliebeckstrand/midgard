/**
 * The `rtl` and `ltr` Tailwind variants. `ui/tailwind.css` loads this plugin
 * with `@plugin`.
 *
 * The plugin replaces the two built-in variants of Tailwind with the same
 * names, so each class of ui and of the apps keeps its variant. The built-in
 * `rtl` variant is `&:where(:dir(rtl), [dir="rtl"], [dir="rtl"] *)`. Its
 * attribute arms also match a left-to-right box inside a right-to-left box, so
 * such a box mirrors its icons and its offsets. The built-in `ltr` variant has
 * the same fault for a right-to-left box inside a left-to-right box.
 *
 * `:dir()` reads the direction of the nearest `dir` attribute, so these
 * variants read only `:dir()`. Each browser of the floor in `.browserslistrc`
 * has `:dir()`.
 *
 * Each selector is in `:where()`, so the variants add no specificity, as the
 * built-in variants add none. A replaced variant keeps the sort position of the
 * built-in variant.
 */

import type { PluginAPI, PluginCreator } from 'tailwindcss/plugin'

/** A rule of CSS in the object form of a Tailwind plugin. */
type CssInJs = Parameters<PluginAPI['addBase']>[0]

/** A direction of the text. */
type Direction = 'ltr' | 'rtl'

/**
 * The rules that apply `rules` to the element in a `direction` context. A
 * plugin that writes its own CSS, such as `core/scroll/fade.ts`, spreads these
 * rules into its rule.
 */
export function directionRules(direction: Direction, rules: CssInJs): CssInJs {
	return {
		[`&:where(:dir(${direction}))`]: rules,
	}
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addVariant }) => {
	addVariant('ltr', directionRules('ltr', { '@slot': {} }))
	addVariant('rtl', directionRules('rtl', { '@slot': {} }))
}
