/**
 * The colors of the focus ring. `ui/tailwind.css` loads this plugin with
 * `@plugin`.
 *
 * Each focus ring paints in `focus-600` on light and `focus-500` on dark
 * (`sen.focus`). The two colors read `--focus-600` and `--focus-500`. The
 * plugin sets them on the root element: blue-600 and blue-500
 * (`FOCUS_DEFAULT`). The class of a preset (`focusToneClass`), such as
 * `focus-rose`, gives an element and its contents the two colors of the
 * preset. On the root, it gives them to the page. An app can also set the two
 * variables to a color of its own. A box that sets `--focus-ink`, such as
 * the actions of a solid Alert, gives that color to each ring in it, in place of
 * the two.
 * The plugin also adds the `focus-aurora` variant, which applies under the class
 * of the `'aurora'` setting.
 *
 * The `focus-hue` utility goes on each element that paints a focus ring,
 * while the ring shows. With the `aurora` setting, it gives the element and its
 * `::after` the two focus colors at the hue of `--focus-hue`, and turns the
 * hue through the spectrum. The ring is one color at each moment. Each hue
 * has the same lightness, so it keeps 3:1 against each ground of a ring
 * (WCAG 1.4.11, `focus-hues.test.ts`). Under reduced motion, from the
 * platform or from the Motion setting, the hue holds still. With another setting, the utility does nothing.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { ROOT_REDUCED_MOTION_CLASS } from '../motion/root.ts'
import type { FocusColors } from './root.ts'
import { FOCUS_DEFAULT, FOCUS_PRESETS, ROOT_FOCUS_AURORA_CLASS, focusToneClass } from './root.ts'

/** The selector of the `focus-aurora` variant. */
const AURORA = `&:where(.${ROOT_FOCUS_AURORA_CLASS} *)`

/**
 * The root with the `'reduced'` Motion setting, as the `motion-safe` variant
 * reads it (`core/motion/variants.ts`). The turn is gated as that variant
 * is: the platform asks for no reduction, and the root does not have the
 * class.
 */
const REDUCED = `:where(.${ROOT_REDUCED_MOTION_CLASS}, .${ROOT_REDUCED_MOTION_CLASS} *)`

/** The two focus colors of `colors`. */
function vars({ hue, light, dark }: FocusColors) {
	return {
		'--focus-600': `var(--color-${hue}-${light})`,
		'--focus-500': `var(--color-${hue}-${dark})`,
	}
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase, addUtilities, addVariant }) => {
	addBase({
		':root': vars(FOCUS_DEFAULT),
		[`.${focusToneClass('default')}`]: vars(FOCUS_DEFAULT),
		...Object.fromEntries(
			Object.entries(FOCUS_PRESETS).map(([preset, colors]) => [
				`.${focusToneClass(preset as keyof typeof FOCUS_PRESETS)}`,
				vars(colors),
			]),
		),
	})

	addVariant('focus-aurora', AURORA)

	addUtilities({
		'.focus-hue': {
			[AURORA]: {
				'&, &::after': {
					'--focus-aurora-600': 'oklch(0.55 0.2 var(--focus-hue))',
					'--focus-aurora-500': 'oklch(0.7 0.16 var(--focus-hue))',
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
