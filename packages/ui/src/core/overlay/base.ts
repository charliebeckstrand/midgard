/**
 * The base styles that dim the page under an overlay. `ui/tailwind.css` loads
 * this plugin with `@plugin`.
 *
 * An overlay fixed to the viewport does not paint a scrim over the page. It
 * marks the elements of the page outside its box with {@link PAGE_DIM_ATTRIBUTE}
 * (`utilities/page-dim.ts`), and these rules give each marked element a
 * `filter`. The filter has the look of the scrim of a panel
 * (`omote.backdrop`): a `flat` dim is the page at half strength toward the
 * fill, with an 8 px blur, and a `glass` dim is the page at a quarter, with no
 * blur. The `clear` value has no filter. A marked element has this value while
 * the overlay plays its exit, so the filter fades out.
 *
 * The reason is the on-screen keyboard of iOS Chrome. As the keyboard moves,
 * iOS Chrome shows the band that the keyboard uncovers from the page alone,
 * for one or two frames. It paints no fixed layer there, so a scrim did not
 * cover that band, and the page showed in it at full contrast. A filter on the
 * page is a part of the page, so the band shows dim too.
 *
 * In light mode, the fill is white. `invert(1) brightness(x) invert(1)` gives
 * `1 - x (1 - c)` for each channel `c`, which is the page mixed with white at
 * the strength `1 - x`. In dark mode, `brightness(x)` mixes the page with
 * black, and the fill is near black. While the root has the `surfaces-glass`
 * class, a flat dim has the look of a glass dim, as the scrim does before
 * hydration.
 *
 * The filter fades with the fade of the overlay (`ugoki.overlay`): 150 ms, ease
 * out.
 *
 * An overlay under another overlay is a part of the page of the top overlay,
 * so it is dim too. When the lower overlay closes, it has no dim at once, also
 * while the top overlay is open or plays its exit. Its root has
 * {@link CLOSED_OVERLAY_ATTRIBUTE} for its exit. A filter on the root holds
 * the panel that slides out, and WebKit then paints the slide in a buffer of
 * the filter. On iOS, that buffer clips the panel to the part above the
 * on-screen keyboard, and the slide drops frames.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { ROOT_GLASS_SURFACES_CLASS } from '../surfaces/root.ts'

/** The attribute that marks an element of the page under an overlay. */
export const PAGE_DIM_ATTRIBUTE = 'data-page-dim'

/** The attribute on the root of an overlay that is closed and plays its exit. */
export const CLOSED_OVERLAY_ATTRIBUTE = 'data-overlay-closed'

/**
 * The value of the mark: the strength of the dim, or `clear` while the overlay
 * plays its exit.
 */
export type PageDim = 'flat' | 'glass' | 'clear'

/** The filter of each strength, in each mode. */
const filters = {
	light: {
		flat: 'blur(8px) invert(1) brightness(0.5) invert(1)',
		glass: 'invert(1) brightness(0.25) invert(1)',
	},
	dark: { flat: 'blur(8px) brightness(0.5)', glass: 'brightness(0.25)' },
} as const

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase }) => {
	const flat = `[${PAGE_DIM_ATTRIBUTE}='flat']`

	const glass = `[${PAGE_DIM_ATTRIBUTE}='glass']`

	const root = `:root.${ROOT_GLASS_SURFACES_CLASS}`

	addBase({
		[`[${PAGE_DIM_ATTRIBUTE}]`]: { transition: 'filter 150ms cubic-bezier(0, 0, 0.58, 1)' },
		[flat]: { filter: filters.light.flat },
		[`${glass}, ${root} ${flat}`]: { filter: filters.light.glass },
		[`:root.dark ${flat}`]: { filter: filters.dark.flat },
		[`:root.dark ${glass}, ${root}.dark ${flat}`]: { filter: filters.dark.glass },
		// The rule wins over the dim of each mode and each surface, whatever the
		// specificity of their selectors.
		[`[${PAGE_DIM_ATTRIBUTE}][${CLOSED_OVERLAY_ATTRIBUTE}]`]: {
			filter: 'none !important',
			transition: 'none !important',
		},
	})
}
