/**
 * Timeline kata: the unit of `<Timeline>`. The root slot is the list, and the
 * `item`, `marker`, `dot`, `disc`, `title`, `description`, and `timestamp` slots are
 * the parts of a row. The root and `marker` have an `orientation` axis. The `lineBefore` and
 * `lineAfter` axes of `marker` paint the connector rails, and `color` is the
 * fill of a decorative dot in each hue. `tint` is the colors of a disc. `skeleton` is the form of the
 * `TimelineSkeleton` rows.
 */
import type { Color, VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, iro, kasane, kokkaku, narabi, omote, ugoki, zu } from '../kiso'
import type { SwatchVariants } from './swatch'

const { palette, text } = iro
const { rounded } = kasane
const { marker } = zu
const { flex } = narabi
const { bg, rail } = omote
const { css } = ugoki

/**
 * The rail into the marker in each hue, at the `zu.marker` shade of the dot.
 * That shade clears non-text 3:1 on the page. The zinc rail is a subtle
 * structural rail. The `before:` and `after:` prefixes are literal classes,
 * because the scanner of Tailwind finds only literal strings.
 */
const lineBefore = {
	zinc: mode('before:bg-zinc-200', 'dark:before:bg-zinc-700'),
	red: mode('before:bg-red-600', 'dark:before:bg-red-500'),
	amber: mode('before:bg-amber-600', 'dark:before:bg-amber-600'),
	green: mode('before:bg-green-600', 'dark:before:bg-green-600'),
	blue: mode('before:bg-blue-600', 'dark:before:bg-blue-500'),
} satisfies Record<Color, string[]>

/** The rail out of the marker in each hue, as `lineBefore` gives the rail into it. */
const lineAfter = {
	zinc: mode('after:bg-zinc-200', 'dark:after:bg-zinc-700'),
	red: mode('after:bg-red-600', 'dark:after:bg-red-500'),
	amber: mode('after:bg-amber-600', 'dark:after:bg-amber-600'),
	green: mode('after:bg-green-600', 'dark:after:bg-green-600'),
	blue: mode('after:bg-blue-600', 'dark:after:bg-blue-500'),
} satisfies Record<Color, string[]>

export const k = defineKata(
	{
		/**
		 * `--timeline-inset` is the space around a dot that gives it the box of a
		 * disc. It is 0 until a row of the list holds a disc. The space then puts the
		 * titles of the list on one line. Each list sets it,
		 * so a nested timeline does not take the value of the list around it.
		 */
		base: [
			'list-none p-0 m-0',
			'[--timeline-inset:0px] has-[>li>[data-disc]]:[--timeline-inset:--spacing(1.75)]',
		],
		/**
		 * The list projects the layout of its orientation onto its direct `li`
		 * items, so an item reads no orientation and renders on the server. The
		 * direct-child selectors keep a nested timeline independent. A plain rule
		 * has no specificity (`:where`), and a density step sits in the `density`
		 * layer, so a class that a consumer gives an item still wins. The rule of
		 * the last item has the specificity of one class, below a `last:` class
		 * that a consumer gives the item. The item
		 * spacing takes the step of the nearest density scope. At `md` an item is
		 * `pb-8` (`pt-8` when horizontal) with a `gap-x-4` column gap. A disc in a
		 * row adds its extra height to the top padding of each horizontal item.
		 * The dot, the disc, and the gap between horizontal columns keep one size.
		 */
		orientation: {
			// The first column of an item takes the width of the marker, which is the
			// only part in it.
			vertical: [
				flex.col,
				'[:where(&>li)]:grid [:where(&>li)]:grid-cols-[auto_1fr]',
				dan.gap.timeline.x,
				dan.space.timeline.bottom,
				'[:where(&>li):last-child]:pb-0',
				// A disc can be taller than the line of a title, so the title sits on
				// the center line of its marker.
				'[:where(&>li>[data-slot=timeline-title])]:self-center',
			],
			// The row scrolls in the list. While it overflows, the edge with more
			// content behind it fades, and the list is a tab stop with an inset ring.
			// The start padding of an item places the content and the marker, which
			// sits at the start of the content box. The minimum width stops a column
			// at a readable measure; past it, the row scrolls in the list.
			horizontal: [
				'flex flex-row',
				...rail,
				'[:where(&>li)]:flex [:where(&>li)]:flex-col [:where(&>li)]:min-w-48 [:where(&>li)]:ps-[6.5px] [:where(&>li)]:pe-8 [:where(&>li):last-child]:pe-0',
				dan.space.timeline.top,
				dan.space.timeline.disc,
			],
		},
		slots: {
			/**
			 * The text takes the step of the nearest density scope: at `md` a
			 * `text-lg` title, a `text-base` description, and a `text-sm` timestamp.
			 */
			item: 'relative overflow-hidden',
			marker: {
				base: [
					flex.inline,
					'z-10 relative justify-center',
					// Line segments anchor to the marker and are clipped to the item via
					// overflow-hidden; adjacent items meet at the shared edge. A segment is
					// longer than an item, also one taller than the screen. It is not
					// `infinity`, because at that length the browser rounds its place and
					// leaves a gap beside the marker.
					'before:content-[""] before:absolute',
					'after:content-[""] after:absolute',
					// First item has no inbound line; last item has no outbound line. The
					// child selectors keep the lines of a timeline inside such an item.
					'[li:first-child>&]:before:hidden',
					'[li:last-child>&]:after:hidden',
					// The rails are only backgrounds, which forced colors remove. They paint
					// in CanvasText, as a `sen.forced.shape` does.
					'forced-colors:before:bg-[CanvasText] forced-colors:after:bg-[CanvasText]',
				],
				orientation: {
					vertical: [
						'col-start-1 row-start-1 self-center justify-self-center',
						'm-(--timeline-inset)',
						'before:bottom-full before:left-1/2 before:-translate-x-1/2',
						'before:h-[100000px] before:w-0.5',
						'after:top-full after:left-1/2 after:-translate-x-1/2',
						'after:h-[100000px] after:w-0.5',
					],
					horizontal: [
						// The marker sets no inline offset, so it keeps its static place: the
						// start of the content box of the item, where the content starts.
						'absolute top-0 my-(--timeline-inset)',
						'before:inset-e-full before:top-1/2 before:-translate-y-1/2',
						'before:h-0.5 before:w-[100000px]',
						'after:inset-s-full after:top-1/2 after:-translate-y-1/2',
						'after:h-0.5 after:w-[100000px]',
					],
				},
				lineBefore,
				lineAfter,
				/** The box of the marker: a disc for the `marker` of a row, or a dot. */
				disc: {
					true: 'size-7 [--timeline-inset:0px]',
					false: 'size-3.5',
				},
				slots: {
					// The inner dot (a StatusDot or a decorative Swatch) fills the marker box
					// and rides above the connector rails.
					dot: {
						base: 'z-10 relative size-full',
						/** The pulse animation of a decorative dot. A StatusDot pulses itself. */
						pulse: {
							true: css.pulse,
							false: '',
						},
					},
					/**
					 * The disc of an icon. Its colors are in `tint`. `plain` keeps the space
					 * of the disc and paints nothing. An avatar fills the disc, so the disc
					 * then paints nothing too. Forced colors show the transparent border.
					 */
					disc: {
						base: [
							flex.inline,
							'z-10 relative size-full justify-center',
							rounded.full,
							'has-data-[slot=avatar]:border-0 has-data-[slot=avatar]:bg-transparent',
						],
						variant: {
							solid: 'border border-transparent',
							outline: ['border-2 border-current', ...bg.surface],
							plain: '',
						},
						/** The pulse animation of a disc. */
						pulse: {
							true: css.pulse,
							false: '',
						},
					},
				},
			},
			/**
			 * The text parts carry the place of each orientation, so they read no
			 * orientation. A vertical item is a grid, where the column and the row
			 * place each part. A horizontal item is a flex column, where the order
			 * places each part. Each layout ignores the classes of the other.
			 */
			title: ['font-semibold', dan.text.title, ...text.default, 'col-start-2 row-start-1 order-1'],
			description: [dan.text.body, 'col-start-2 row-start-2 order-2'],
			timestamp: [dan.text.small, ...text.muted, 'col-start-2 row-start-3 order-3 mt-1'],
		},
		defaults: {
			orientation: 'vertical',
			lineBefore: 'zinc',
			lineAfter: 'zinc',
			disc: false,
			variant: 'solid',
			pulse: false,
		},
	},
	{
		/** The fill of a decorative dot in each hue: the `zu.marker` shade. */
		color: marker,
		/**
		 * The colors of a disc in each hue. The zinc fill is the color of the zinc
		 * rail, so a neutral disc and its line read as one.
		 */
		tint: {
			solid: {
				...palette.soft,
				zinc: mode('bg-zinc-200 text-zinc-800', 'dark:bg-zinc-700 dark:text-zinc-100'),
			},
			outline: palette.plain,
			plain: palette.plain,
		},
		skeleton: kokkaku.timeline,
	},
)

/** Recipe variant props for {@link Timeline}: the `orientation` axis of its kata, and the `variant` style of its markers, for consumers composing custom slots. */
export type TimelineVariants = {
	/** The axis of the timeline. @defaultValue 'vertical' */
	orientation?: VariantProps<typeof k>['orientation']
	/**
	 * The style of the markers. A dot takes the `solid` or the `outline` fill of
	 * {@link Swatch}. The disc of an icon takes a fill in the color of the
	 * row, or an outline. `plain` shows an icon with no disc, and a dot stays `solid`. The
	 * root takes no class for it.
	 * @defaultValue 'solid'
	 */
	variant?: Extract<SwatchVariants['variant'], 'solid' | 'outline'> | 'plain'
}
