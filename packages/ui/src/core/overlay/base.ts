/**
 * The base styles that dim the page under an overlay. `ui/tailwind.css` loads
 * this plugin with `@plugin`.
 *
 * By default, an overlay fixed to the viewport marks the elements of the page
 * outside its box with {@link PAGE_DIM_ATTRIBUTE}
 * (`utilities/page-dim.ts`), and these rules give each marked element a
 * `filter`. The filter has the look of the scrim of a panel
 * (`omote.backdrop`): a `flat` dim is the page at half strength toward the
 * fill, with an 8 px blur, and a `glass` dim is the page at a quarter, with no
 * blur.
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
 * does not change. A travel from `none` would take `invert` through 0.5, where
 * each color of the page is the same gray.
 *
 * The dim follows the panel of the overlay: its open, its close, and the finger
 * that swipes it (`primitives/panel/panel-travel.ts`). The share of the dim that
 * stays, from 1 to 0, is in {@link PAGE_DIM_SHARE}. The property does not inherit,
 * so a write restyles only the marked element. {@link HELD_DIM_ATTRIBUTE} gives
 * the filter a layer of its own while the panel moves, and in the frame before.
 *
 * A drawer with no text field opens no keyboard, so it can keep the dim off a large page
 * (`dim="backdrop"` of `DrawerPanel`). Its backdrop has {@link BACKDROP_DIM_ATTRIBUTE}, and the
 * rules give it the same filter as a `backdrop-filter`. The filter takes the ground too.
 *
 * The fill of `<body>` is the ground of the page, and it is not in a marked
 * element. The overlay can be in `<body>`, so `<body>` takes no filter. It has
 * {@link PAGE_GROUND_ATTRIBUTE}, and the rules paint white or black over its fill
 * at the strength of the dim. The result is the color that the filter gives. An
 * element that paints the ground again, such as a sticky header, thus stays the
 * color of the page around it.
 *
 * An overlay under another overlay is a part of the page of the top overlay,
 * so it is dim too. Its panel has the mark, and its root does not, because a
 * filter on the root takes the blur from a glass panel. When the lower overlay
 * closes, it has no dim at once, also while the top overlay is open or plays its
 * exit. Its root has {@link CLOSED_OVERLAY_ATTRIBUTE} for its exit. With a filter
 * on the panel that slides out, WebKit paints the slide in a buffer of the
 * filter. On iOS, that buffer clips the panel to the part above the on-screen
 * keyboard, and the slide drops frames.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { ROOT_GLASS_SURFACES_CLASS } from '../surfaces/root.ts'

/** The attribute that marks an element of the page under an overlay. */
export const PAGE_DIM_ATTRIBUTE = 'data-page-dim'

/** The attribute that marks `<body>`, the ground of the page, under an overlay. */
export const PAGE_GROUND_ATTRIBUTE = 'data-page-ground'

/** The attribute that marks the backdrop of an overlay that dims the page through it. */
export const BACKDROP_DIM_ATTRIBUTE = 'data-backdrop-dim'

/** The attribute on the root of an overlay that is closed and plays its exit. */
export const CLOSED_OVERLAY_ATTRIBUTE = 'data-overlay-closed'

/** The value of the mark: the strength of the dim. */
export type PageDim = 'flat' | 'glass'

/** How much each dim covers of the page. */
export const PAGE_DIM_STRENGTH: Record<PageDim, number> = { flat: 0.5, glass: 0.75 }

/** The attribute on an element whose dim follows a panel that moves. */
export const HELD_DIM_ATTRIBUTE = 'data-page-dim-held'

/** The property that holds the share of the dim that stays: 1 for the whole dim, and 0 for none. */
export const PAGE_DIM_SHARE = '--page-dim-share'

/** The property that holds how much the dim covers of the ground, from 0 to 1. An animation can run it. */
export const PAGE_GROUND_DIM = '--page-ground-dim'

/** The share of the dim that stays, as a value of CSS. */
const SHARE = `var(${PAGE_DIM_SHARE})`

/** The filter of `surface`, with a blur of `radius` px, for the share of the dim that stays. */
function dim(mode: 'light' | 'dark', surface: PageDim, radius: number) {
	const strength = PAGE_DIM_STRENGTH[surface]

	const blur = `blur(calc(${radius}px * ${SHARE}))`

	const brightness = `brightness(calc(1 - ${strength} * ${SHARE}))`

	return mode === 'light' ? `${blur} invert(1) ${brightness} invert(1)` : `${blur} ${brightness}`
}

/** The filter of each strength, in each mode. */
const filters = {
	light: { flat: dim('light', 'flat', 8), glass: dim('light', 'glass', 0) },
	dark: { flat: dim('dark', 'flat', 8), glass: dim('dark', 'glass', 0) },
} as const

/** The rules that give each element with `attribute` the filter of its strength, as `property`. */
function dimRules(attribute: string, property: 'filter' | 'backdrop-filter') {
	const flat = `[${attribute}='flat']`

	const glass = `[${attribute}='glass']`

	const root = `:root.${ROOT_GLASS_SURFACES_CLASS}`

	return {
		[flat]: { [property]: filters.light.flat },
		[`${glass}, ${root} ${flat}`]: { [property]: filters.light.glass },
		[`:root.dark ${flat}`]: { [property]: filters.dark.flat },
		[`:root.dark ${glass}, ${root}.dark ${flat}`]: { [property]: filters.dark.glass },
	}
}

/** How much `surface` covers of the ground, for the share of the dim that stays. */
const groundDim = (surface: PageDim) => ({
	[PAGE_GROUND_DIM]: `calc(${PAGE_DIM_STRENGTH[surface]} * ${SHARE})`,
})

/** The layer of one color over the fill of the ground. `channels` are the channels of `rgb()`. */
function groundLayer(channels: string) {
	const color = `rgb(${channels} / var(${PAGE_GROUND_DIM}))`

	return { 'background-image': `linear-gradient(${color}, ${color})` }
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase }) => {
	const ground = `[${PAGE_GROUND_ATTRIBUTE}]`

	const root = `:root.${ROOT_GLASS_SURFACES_CLASS}`

	addBase({
		[`@property ${PAGE_DIM_SHARE}`]: {
			syntax: "'<number>'",
			inherits: 'false',
			'initial-value': '1',
		},
		[`@property ${PAGE_GROUND_DIM}`]: {
			syntax: "'<number>'",
			inherits: 'false',
			'initial-value': '0',
		},
		...dimRules(PAGE_DIM_ATTRIBUTE, 'filter'),
		...dimRules(BACKDROP_DIM_ATTRIBUTE, 'backdrop-filter'),
		[`[${PAGE_GROUND_ATTRIBUTE}='flat']`]: groundDim('flat'),
		[`[${PAGE_GROUND_ATTRIBUTE}='glass'], ${root} ${ground}`]: groundDim('glass'),
		[ground]: groundLayer('255 255 255'),
		[`:root.dark ${ground}`]: groundLayer('0 0 0'),
		[`[${HELD_DIM_ATTRIBUTE}]`]: { 'will-change': 'filter' },
		// The filter wins over the dim of each mode and each surface, whatever the
		// specificity of their selectors. The inline `will-change` of the panel wins over
		// this one, so the panel keeps its own layer for the slide.
		[`[${CLOSED_OVERLAY_ATTRIBUTE}] [${PAGE_DIM_ATTRIBUTE}]`]: {
			filter: 'none !important',
			'will-change': 'auto',
		},
	})
}
