// biome-ignore-all lint/plugin/no-physical-side: the `left` and `right` sides of a sheet are physical edges on purpose, beside the logical `start` and `end`

/**
 * Sheet kata: the unit of the `<Sheet>` edge drawer, which extends the panel
 * group. The `base` slot is the panel, with the `side`, `width`, and `surface`
 * axes and the responsive `layout` axis. The `handle` drag grip and the
 * `motion` are extras.
 */
import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, narabi, shaku, ugoki } from '../kiso'
import { grip, panel } from '../kumi/panel'

const { space } = dan
const { flex, overscroll } = narabi

/**
 * The width of a floating sheet on a side, and the widest that a floating `fit`
 * sheet is drawn at: the screen, less the inset of 1rem on each side of it.
 *
 * Stated once because each is the complement of the `*-4` that a floating side
 * sets. Move the panel's float and these have to move with it, and two copies
 * would leave one behind. `sheetCeiling` measures the same gap off the element
 * for the gesture.
 */
const FLOATING_WIDTH = 'w-[calc(100%-2rem)]'
const CAP = 'max-w-[calc(100%-2rem)]'

/**
 * The tallest a floating `top` or `bottom` sheet is drawn at: the screen, less
 * the insets at its top and its bottom edge.
 */
const FLOATING_HEIGHT = 'max-h-[calc(100%-var(--ui-sheet-top)-var(--ui-sheet-bottom))]'

/**
 * The sides that a width docks across. `start` and `end` are the logical
 * edges: the CSS resolves them, so the server markup docks on the correct edge
 * in each direction.
 */
const INLINE_SIDES = ['right', 'left', 'start', 'end'] as const

/** The named `width` steps, each empty on the axis. The compounds give each step its cap. */
const STEPS = Object.fromEntries(Object.keys(shaku.panel).map((width) => [width, []])) as Record<
	keyof typeof shaku.panel,
	never[]
>

/**
 * Each named step, as its cap on the two sides that a width docks across.
 *
 * A `top` or `bottom` sheet gets no cap. Its span is the screen, less its
 * insets when it floats, and a cap would pull it into a corner.
 */
const DOCKED_STEPS = Object.entries(shaku.panel).flatMap(([width, cap]) =>
	INLINE_SIDES.map((side) => ({ side, width, class: cap })),
)

/**
 * The insets of each `layout` of a panel on each side. A `flush` panel meets
 * the screen edges, and it keeps its content clear of the notch or the home
 * indicator in a page with `viewport-fit=cover`. A `floating` panel stands 1rem
 * in from each edge, and further from the top and the bottom edge when the
 * notch or the home indicator needs more (`--ui-sheet-top`,
 * `--ui-sheet-bottom`). The rules of the two layouts on one side write the
 * same properties, so a breakpoint replaces each one.
 */
const INSETS = [
	{
		side: 'right',
		layout: 'flush',
		class:
			'top-0 right-0 bottom-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
	},
	{
		side: 'right',
		layout: 'floating',
		class: ['top-(--ui-sheet-top) right-4 bottom-(--ui-sheet-bottom) pt-0 pb-0', FLOATING_WIDTH],
	},
	{
		side: 'left',
		layout: 'flush',
		class:
			'top-0 bottom-0 left-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
	},
	{
		side: 'left',
		layout: 'floating',
		class: ['top-(--ui-sheet-top) bottom-(--ui-sheet-bottom) left-4 pt-0 pb-0', FLOATING_WIDTH],
	},
	{
		side: 'start',
		layout: 'flush',
		class:
			'top-0 bottom-0 start-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
	},
	{
		side: 'start',
		layout: 'floating',
		class: ['top-(--ui-sheet-top) bottom-(--ui-sheet-bottom) start-4 pt-0 pb-0', FLOATING_WIDTH],
	},
	{
		side: 'end',
		layout: 'flush',
		class:
			'top-0 end-0 bottom-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
	},
	{
		side: 'end',
		layout: 'floating',
		class: ['top-(--ui-sheet-top) end-4 bottom-(--ui-sheet-bottom) pt-0 pb-0', FLOATING_WIDTH],
	},
	// A sheet docked across spans the screen between its side insets, and takes
	// the height of its content. It states the inset of both edges, and the auto
	// margin of the far edge puts it on its own edge. `sheetCeiling` reads the
	// two insets for a drag, and the cap stops the panel at the far one, so a
	// tall sheet scrolls its body and does not run off the screen.
	{
		side: 'top',
		layout: 'flush',
		class: 'inset-x-0 top-0 bottom-0 mb-auto h-fit max-h-full pt-[env(safe-area-inset-top)]',
	},
	{
		side: 'top',
		layout: 'floating',
		class: [
			'inset-x-4 top-(--ui-sheet-top) bottom-(--ui-sheet-bottom) mb-auto h-fit pt-0',
			FLOATING_HEIGHT,
		],
	},
	{
		side: 'bottom',
		layout: 'flush',
		class: 'inset-x-0 top-0 bottom-0 mt-auto h-fit max-h-full pb-[env(safe-area-inset-bottom)]',
	},
	{
		side: 'bottom',
		layout: 'floating',
		class: [
			'inset-x-4 top-(--ui-sheet-top) bottom-(--ui-sheet-bottom) mt-auto h-fit pb-0',
			FLOATING_HEIGHT,
		],
	},
]

/**
 * The width of a `fit` panel on a side, in each `layout`. A flush panel fills
 * the screen. A floating panel takes the width of its content under the cap,
 * with no second inset: the cap already puts the far edge a step in from the
 * screen's. A second inset over-constrains the box once a drag sets a width,
 * and the browser can then drop the docked inset, so the sheet comes away from
 * its edge.
 */
const DOCKED_WIDTHS = INLINE_SIDES.flatMap((side) => [
	{ side, width: 'fit', layout: 'flush', class: 'w-full max-w-none' },
	{ side, width: 'fit', layout: 'floating', class: ['w-max', CAP] },
])

export const k = defineKata(
	{
		extends: panel,
		base: [
			'absolute overflow-y-auto',
			overscroll.contain,
			// The insets of a floating panel at the top and the bottom edge: 1rem, or
			// the notch or the home indicator in a page with `viewport-fit=cover`.
			'[--ui-sheet-top:max(1rem,env(safe-area-inset-top))]',
			'[--ui-sheet-bottom:max(1rem,env(safe-area-inset-bottom))]',
		],
		// The `layout` rules give a side its insets and its width. A logical side
		// slides by the sign of its inline axis.
		side: {
			right: [],
			left: [],
			start: ugoki.inlineSign,
			end: ugoki.inlineSign,
			top: [],
			bottom: [],
		},
		// The named steps are max-widths and nothing more, so they stay the shared
		// scale. `fit` is a different kind of answer (the panel takes the width of
		// what it holds), so it is stated here rather than pushed into a scale
		// Dialog also reads.
		//
		// Every step is empty on the axis, because a width only means something on
		// the sides it is docked across. The compounds below give each named step
		// to `right` and `left`, and the `layout` rules give `fit` its classes. A
		// `top` or `bottom` sheet spans the screen, less its insets when it
		// floats, and a cap or a shrink-wrap would pull it into a corner.
		width: { ...STEPS, fit: [] },
		/**
		 * Where the panel sits on its side: `flush` with the screen edges and
		 * square corners, or `floating` 1rem in from each edge with round corners.
		 * The compound rules give a side its insets.
		 */
		responsive: { layout: { flush: 'rounded-none', floating: 'rounded-2xl' } },
		compound: [...DOCKED_STEPS, ...INSETS, ...DOCKED_WIDTHS],
		slots: {
			// The header stands the panel inset from the top edge, as the header of a
			// drawer does (see `kata/drawer.ts`).
			header: [space.panel.x, space.panel.top],
			title: [space.panel.x, space.panel.top, 'in-data-[slot=sheet-header]:p-0'],
			description: [space.panel.x, 'in-data-[slot=sheet-header]:px-0'],
			footer: [space.panel.x, space.panel.bottom],
			body: ['flex-1', space.panel.mx, space.panel.first.sheet, space.panel.last.sheet],
			/**
			 * The optional wrapper around the body and the footer. A sheet on a side has
			 * the height of the screen. The wrapper fills that height, so the body can
			 * grow and the footer stays at the foot of the panel.
			 */
			content: 'flex-1',
		},
		defaults: { side: 'right', width: 'md' },
	},
	{
		/**
		 * The drag handle: a grab area tall enough to aim at (`base`), and the bar
		 * that it draws as its `::after`, which the reader actually sees (`bar`).
		 *
		 * On a sheet docked to a side, the grip rides the inline edge of the panel and
		 * not the column of slots, because the slots run along it. The grab area is
		 * the full height, so the reach is the panel's rather than the bar's. On a
		 * sheet docked across, the grip is a row at the edge that faces the screen.
		 * Neither covers the content of a slot. `grip.area` carries the rest.
		 *
		 * `side` puts it on the edge that faces the screen: a right-hand sheet grows
		 * leftward, so its grip is on the left.
		 */
		handle: {
			base: [flex.col, 'z-10', ...grip.area],
			side: {
				// The full-height reach belongs to the two side arms only. In the base, it
				// survives the `bottom-0` of a cross arm, and the strip covers the panel.
				// On a side, the strip lies over the inset and is as thick as the inset at
				// each density step, so it covers no content of a slot. It lies over the 4px
				// room of the body for its focus rings.
				right: ['absolute inset-y-0 left-0', space.panel.grip.x],
				left: ['absolute inset-y-0 right-0', space.panel.grip.x],
				start: ['absolute inset-y-0 end-0', space.panel.grip.x],
				end: ['absolute inset-y-0 start-0', space.panel.grip.x],
				// Across, the strip is a row of the panel at its edge, as the grip of a
				// drawer is. It lies over the inset of the slot next to it and keeps the
				// reach of the drawer grip. `sticky` holds it at the edge when the panel
				// scrolls.
				top: ['sticky bottom-0 order-last w-full shrink-0 py-3', space.panel.grip.over.top],
				bottom: ['sticky top-0 w-full shrink-0 py-3', space.panel.grip.over.bottom],
			},
			/** Keyed by the separator's own line: a sheet docked to a side is grabbed the other way from one docked across. */
			bar: grip.bar,
		},
		motion: ugoki.panel,
		/** The motion under reduced motion: the panel shows with no slide. */
		still: {
			right: ugoki.still(ugoki.panel.right),
			left: ugoki.still(ugoki.panel.left),
			start: ugoki.still(ugoki.panel.start),
			end: ugoki.still(ugoki.panel.end),
			top: ugoki.still(ugoki.panel.top),
			bottom: ugoki.still(ugoki.panel.bottom),
		},
	},
)

/** Recipe variant props for the {@link Sheet} panel: its styling axes (`side`, `width`, `surface`), for consumers composing custom slots. */
export type SheetPanelVariants = Omit<
	VariantProps<typeof k>,
	'side' | 'width' | 'surface' | 'layout'
> & {
	/** The edge of the screen that the panel docks to. `start` and `end` follow the reading direction. @defaultValue 'right' */
	side?: VariantProps<typeof k>['side']
	/** The maximum width of a panel on the left or the right side. `fit` takes the width of the content. @defaultValue 'md' */
	width?: VariantProps<typeof k>['width']
	/** The surface of the panel: `flat` is opaque, and `glass` is translucent and blurred. @defaultValue 'flat' */
	surface?: VariantProps<typeof k>['surface']
}
