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
 * blur. The `clear` value has a filter that changes nothing. A marked element has
 * this value while the overlay plays its exit, so the filter fades out. It also
 * has the value before its first dim, so the filter fades in.
 *
 * The page holds the dim because of the on-screen keyboard of iOS Chrome. As the
 * keyboard moves, iOS Chrome shows the band that the keyboard uncovers from the
 * page alone, for one or two frames. It paints no fixed layer there, so a scrim
 * did not cover that band, and the page showed in it at full contrast. A filter
 * on the page is a part of the page, so the band shows dim too.
 *
 * In light mode, the fill is white. `invert(1) brightness(x) invert(1)` gives
 * `1 - x (1 - c)` for each channel `c`, which is the page mixed with white at
 * the strength `1 - x`. In dark mode, `brightness(x)` mixes the page with
 * black, and the fill is near black. While the root has the `surfaces-glass`
 * class, a flat dim has the look of a glass dim, as the scrim does before
 * hydration.
 *
 * Each filter of a mode has the same functions in the same order, and `invert(1)`
 * does not change. A fade from `none` would take `invert` through 0.5, where each
 * color of the page is the same gray.
 *
 * The filter fades with the fade of the overlay (`ugoki.overlay`): 150 ms, ease
 * out.
 *
 * A swipe that closes a panel lightens the dim with the finger. It writes the
 * share of the dim that stays, from 1 to 0, to {@link PAGE_DIM_SHARE}, and it sets
 * {@link HELD_DIM_ATTRIBUTE}, which turns the fade off and gives the filter a layer
 * of its own. The property does not inherit, so a write restyles only the marked
 * element. The scrim of an overlay scales its fill and its blur with the same
 * property (`omote.backdrop`), because Motion writes its `opacity`.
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

/** The attribute on an element whose dim a swipe holds. */
export const HELD_DIM_ATTRIBUTE = 'data-page-dim-held'

/** The property that holds the share of the dim that a swipe leaves: 1 for the whole dim, and 0 for none. */
export const PAGE_DIM_SHARE = '--page-dim-share'

/** The filter that dims by `strength`, with a blur of `radius` px, for the share of the dim that stays. */
function dim(mode: 'light' | 'dark', strength: number, radius: number) {
	const share = `var(${PAGE_DIM_SHARE})`

	const blur = `blur(calc(${radius}px * ${share}))`

	const brightness = `brightness(calc(1 - ${strength} * ${share}))`

	return mode === 'light' ? `${blur} invert(1) ${brightness} invert(1)` : `${blur} ${brightness}`
}

/** The filter of each strength, in each mode. */
const filters = {
	light: { flat: dim('light', 0.5, 8), glass: dim('light', 0.75, 0), clear: dim('light', 0, 0) },
	dark: { flat: dim('dark', 0.5, 8), glass: dim('dark', 0.75, 0), clear: dim('dark', 0, 0) },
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
		[`@property ${PAGE_DIM_SHARE}`]: {
			syntax: "'<number>'",
			inherits: 'false',
			'initial-value': '1',
		},
		[`[${PAGE_DIM_ATTRIBUTE}]`]: {
			filter: filters.light.clear,
			transition: 'filter 150ms cubic-bezier(0, 0, 0.58, 1)',
		},
		[`:root.dark [${PAGE_DIM_ATTRIBUTE}]`]: { filter: filters.dark.clear },
		[flat]: { filter: filters.light.flat },
		[`${glass}, ${root} ${flat}`]: { filter: filters.light.glass },
		[`:root.dark ${flat}`]: { filter: filters.dark.flat },
		[`:root.dark ${glass}, ${root}.dark ${flat}`]: { filter: filters.dark.glass },
		[`[${PAGE_DIM_ATTRIBUTE}][${HELD_DIM_ATTRIBUTE}]`]: {
			transition: 'none',
			'will-change': 'filter',
		},
		// The rule wins over the dim of each mode and each surface, whatever the
		// specificity of their selectors.
		[`[${PAGE_DIM_ATTRIBUTE}][${CLOSED_OVERLAY_ATTRIBUTE}]`]: {
			filter: 'none !important',
			transition: 'none !important',
		},
	})
}
