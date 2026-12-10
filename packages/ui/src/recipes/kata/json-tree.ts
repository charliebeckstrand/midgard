/**
 * JSON-tree kata: the unit of the collapsible JSON viewer. The `value` slot
 * takes a syntax color for each {@link JsonValueType} (the `type` axis),
 * authored inline with `mode()`. These editor-style
 * hues are local to this viewer, not a shared iro palette. Rows, the expand
 * toggle, chevron, and the collapse motion config round out the surface.
 */
import { defineKata, mode } from '../../core/recipe'
import { hannou, iro, ji, kasane, narabi, sen, ugoki } from '../kiso'

const { cursor, fg, turn } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex, nest } = narabi
const { collapse } = ugoki
const { focus, forced } = sen

/** The syntax-highlight classes a {@link JsonTree} node can take: one per primitive value kind plus `key` for object property names. */
export type JsonValueType = 'string' | 'number' | 'boolean' | 'null' | 'key'

const color = {
	key: mode('text-sky-700', 'dark:text-sky-400'),
	string: mode('text-emerald-700', 'dark:text-emerald-400'),
	number: mode('text-amber-700', 'dark:text-amber-400'),
	boolean: mode('text-violet-700', 'dark:text-violet-400'),
	null: text.muted,
} satisfies Record<JsonValueType, readonly string[] | string>

const row = [
	'group/json-node',
	flex.row,
	'w-full',
	nest.gap,
	'py-0.5',
	size.sm,
	rounded.lg,
	// The ring of `sen.focus.within.row` marks the focused row (WCAG 2.4.7,
	// 1.4.11). The leaf and the toggle remove their own outline. The row takes no
	// wash: a keyboard reader reads the row that has the focus, and a wash under
	// the syntax inks, or under the match wash, puts them below 4.5:1 (1.4.3).
	...focus.within.row,
]

export const k = defineKata(
	{
		base: [
			'inline-flex flex-col',
			'font-mono',
			// The inputs of `narabi.nest`: the width of the `sm` chevron icon and the
			// gap after it. They are fixed, as the text and the row padding are, so the
			// tree keeps one geometry at each density step.
			'[--nest-mark:--spacing(4.5)] [--nest-gap:--spacing(1)]',
		],
		/**
		 * The scroller of the windowed tree. Focus parks on it while the focused row is outside
		 * the window. `focus.inset` removes the browser outline and draws the inset ring of the
		 * library. The scroll clips an outset ring. A window is never taller than the screen, so
		 * `region.fill` in a parent with no height still binds. A length cap holds the screen in
		 * the style of the tree.
		 */
		windowed: { true: [focus.inset, 'max-h-dvh'], false: '' },
		/**
		 * The scroll region that `maxHeight` makes: `cap` under a CSS length, which
		 * the style of the tree gives, and `fill` under `'fill'`. A print renders
		 * each row, so the region drops its cap and its scroll, the inline cap
		 * included.
		 */
		region: {
			none: '',
			cap: 'overflow-auto print:overflow-visible print:max-h-none!',
			fill: 'h-full overflow-auto print:h-auto print:overflow-visible print:max-h-none!',
		},
		slots: {
			/**
			 * A spacer of the windowed tree. It holds the height of the rows outside the
			 * window. It has no content, so in the `base` flex column it shrinks to zero
			 * when the tree has a bounded height. Then the tree cannot scroll past its
			 * first window. `shrink-0` keeps its size.
			 */
			spacer: 'shrink-0',
			row,
			leaf: [flex.row, 'flex-1', 'min-w-0 outline-none', nest.gap],
			toggle: [
				flex.row,
				'flex-1',
				'min-w-0 text-start',
				...cursor,
				'outline-none',
				nest.gap,
				text.muted,
				fg.hover,
				...fg.open,
				rounded.lg,
			],
			content: {
				base: [flex.inline, 'min-w-0', 'gap-1'],
				// A match renders as `<mark>`. `text-inherit` removes the black ink of
				// the browser `<mark>`, as in the Grid, so the syntax colors stay.
				// Forced colors remove the wash, so a match paints the `Mark` pair of
				// `sen.forced.highlight`, which keeps the contrast of the text on it.
				highlighted: {
					true: [...iro.match, rounded.lg, 'text-inherit', forced.highlight],
					false: '',
				},
			},
			chevron: {
				base: [nest.mark, flex.inline, 'justify-center', ...turn],
				slots: {
					/** The box in place of the chevron on a row that does not open, so the rows align. */
					spacer: ['inline-block', nest.mark],
				},
			},
			index: text.muted,
			punctuation: text.muted,
			summary: text.muted,
			/**
			 * The group of the children of a branch. Its motion clips it only while its
			 * height moves. The group is a block formatting context, so a margin of its
			 * content stays in the height that moves (`ugoki.collapse`).
			 */
			group: 'flow-root',
			/** The start padding of the children of a nested group: one level of `narabi.nest`. */
			indent: nest.indent,
			/** A row of the windowed tree, which pads to the level that its style sets in `--nest-depth`. */
			depth: nest.depth,
			/** The syntax color of a value or a key, by {@link JsonValueType}. */
			value: { type: color },
		},
	},
	{ motion: collapse.fade },
)
