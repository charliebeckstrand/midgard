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
 *
 * The `focus-hue` utility goes on each element that paints a focus ring,
 * while the ring shows. With the `halo` setting, it gives the element and its
 * `::after` the two focus colors at the hue of `--focus-hue`, and turns the
 * hue through the spectrum. The ring is one color at each moment. Each hue
 * has the same lightness, so it keeps 3:1 against each ground of a ring
 * (WCAG 1.4.11, `focus-hues.test.ts`). Under reduced motion, from the
 * platform or from the Motion setting, the hue holds still. With another setting, the utility does nothing.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { ROOT_REDUCED_MOTION_CLASS } from '../motion/root.ts'
import { FOCUS_HUES, focusRootClass, ROOT_FOCUS_HALO_CLASS } from './root.ts'

/** The selector of the `focus-halo` variant. */
const HALO = `&:where(.${ROOT_FOCUS_HALO_CLASS} *)`

/**
 * The root with the `'reduced'` Motion setting, as the `motion-safe` variant
 * reads it (`core/motion/variants.ts`). The turn is gated as that variant
 * is: the platform asks for no reduction, and the root does not have the
 * class.
 */
const REDUCED = `:where(.${ROOT_REDUCED_MOTION_CLASS}, .${ROOT_REDUCED_MOTION_CLASS} *)`

/** The two focus colors of `hue`. */
function colors(hue: string) {
	return { '--focus-600': `var(--color-${hue}-600)`, '--focus-500': `var(--color-${hue}-500)` }
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase, addUtilities, addVariant }) => {
	addBase({
		':root': colors('blue'),
		...Object.fromEntries(FOCUS_HUES.map((hue) => [`:root.${focusRootClass(hue)}`, colors(hue)])),
	})

	addVariant('focus-halo', HALO)

	addUtilities({
		'.focus-hue': {
			[HALO]: {
				'&, &::after': {
					'--focus-halo-600': 'oklch(0.55 0.2 var(--focus-hue))',
					'--focus-halo-500': 'oklch(0.7 0.16 var(--focus-hue))',
				},
				'@media (prefers-reduced-motion: no-preference)': {
					[`&:not(${REDUCED}), &:not(${REDUCED})::after`]: {
						animation: 'var(--animate-focus-hue)',
					},
				},
			},
		},
	})
}
