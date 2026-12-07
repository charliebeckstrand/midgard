/**
 * Tree kata: the unit of the `<Tree>` treeview. The `item.content` row, its
 * `chevron`, and the check `mark` take the step of the nearest density scope.
 * The `base` slot is the container, and `item` is the root of each item.
 * The `item.mark` slot is the mark of the current row, and `item.body` is the
 * content of each row. The `hang` slot is the box of the chevron column. The
 * other slots are the `check` box, `affix`, `label`, and `group`. A tree with no branch and no prefix of a leaf does not show the
 * `hang` box. The `closed` axis of `item.content` gives the row of a closed
 * branch the muted ink. The `indent` axis of `group` pads each nested group. `motion` is the collapse transition, and
 * `still` makes the same move at once for a tree with `animate` off.
 * `skeleton` is the form of the `TreeSkeleton` rows.
 */
import { defineScale } from '../../core/density'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, kasane, kokkaku, narabi, sen, ugoki } from '../kiso'
import { rest } from '../kumi/check'

const { cursor, disabled, fg, tint, turn } = hannou
const { text } = iro
const { rounded, travel } = kasane
const { flex, nest, touch } = narabi
const { focus } = sen
const { collapse, instant } = ugoki

/**
 * The box of a row: its layout, padding, and gap. A row is its own hit area,
 * and the rows touch, so a row takes the coarse floor on a coarse pointer
 * (`narabi.touch.pitchRow`).
 */
const box = [flex.row, dan.space.tree.y, dan.space.tree.x, nest.gap, touch.pitchRow]

/** The box of a skeleton row: the box of a row at the full width of the tree. */
const row = [...box, 'w-full']

/**
 * The check box of a checkable row. It is a picture of the state, not a
 * control: the treeitem carries `aria-checked` and takes the keys. It has the
 * size, the corners, and the zinc fill of the Checkbox box. The row hover
 * darkens the border of a box that is not checked, as a label hover does on a
 * Checkbox. A checked box keeps its border, and the hover dims its fill.
 */
const check = [
	'flex-none',
	flex.inline,
	'justify-center',
	dan.size.check.box,
	dan.radius.check,
	...rest,
	...mode(
		'not-data-checked:group-hover/tree-item:border-zinc-950/70',
		'dark:not-data-checked:group-hover/tree-item:border-white/50',
	),
	'data-checked:bg-zinc-600 data-checked:border-zinc-700/90',
	'data-checked:group-hover/tree-item:opacity-90',
	// Forced colors remove the fill, so a checked or mixed box paints in
	// `Highlight`, as a `sen.forced.mark` does.
	'forced-colors:data-checked:bg-[Highlight]',
]

/**
 * The mark in the check box. It takes the step of the nearest density scope.
 * Under forced colors, it paints in `HighlightText` on the `Highlight` box.
 */
const mark = ['stroke-white', 'forced-colors:stroke-[HighlightText]', dan.size.check.mark]

/**
 * The chevron column. Its width is the mark of `narabi.nest`, the icon size of
 * the step. The column carries `data-open` and turns (`hannou.turn`). In a
 * tree with `animate` off, it carries `data-still` and turns at once.
 */
const chevron = [nest.mark, flex.row, 'justify-center', ...turn, 'data-still:transition-none']

/**
 * The box that holds the chevron column before the box of its row
 * (`narabi.nest.hung`). The fill of the row then starts at the content after
 * the column. The prefix of a leaf is content, so it does not hang.
 */
const hang = [nest.hung, flex.row, 'flex-none']

/**
 * A tree whose rows do not use the chevron column has no column: no row is a
 * branch, and no leaf has a prefix. A row of that tree does not hang a column,
 * so the box of the row starts at the edge of the tree. The rule reads the
 * rows in CSS, so the first paint is correct. Tailwind reads each class as
 * one literal, so the variant is written out in each class.
 */
const flat = {
	row: [
		'group-not-has-[[role=treeitem][aria-expanded],[data-slot=tree-item-prefix]]/tree:ms-0',
		'group-not-has-[[role=treeitem][aria-expanded],[data-slot=tree-item-prefix]]/tree:before:hidden',
	],
	hang: 'group-not-has-[[role=treeitem][aria-expanded],[data-slot=tree-item-prefix]]/tree:hidden',
}

/**
 * The `affix` of the prefix of a leaf. A leaf does not use its chevron column,
 * so the prefix goes there. The column is at least the width of the mark
 * (`narabi.nest.lead`), so a prefix wider than the mark moves the icon and
 * does not cover it.
 */
const lead = [nest.lead, flex.row, 'justify-center']

export const k = defineKata(
	{
		base: [
			flex.col,
			// The rows read the tree for the chevron column (`flat`).
			'group/tree',
			// A stacking context, so a row can go under the other rows while its mark
			// travels, and stay over the surface of the tree.
			travel.group,
			// The inputs of `narabi.nest`: the chevron column and the row gap. The
			// rows, the chevron, and the indent read them.
			dan.size.tree.mark,
			dan.gap.tree,
			// Trims the outer block padding of the first and last visible rows, so the
			// tree is flush with its container. The last visible row is a row of a
			// last item, in a chain of last items. Thus each row of that chain has no
			// bottom padding, and the group of each item in the chain has that space
			// at its top (`group`). The space then opens and closes with the height
			// of the group, and no row moves while the group moves.
			//
			// On a coarse pointer, each row has the floor (`box`), so a trim does not
			// make the tree flush. It only moves the content of the row off the
			// middle of the row. So the trims apply only when the pointer is not
			// coarse, and the pitch of the rows is the floor.
			'not-pointer-coarse:[&>[data-slot=tree-item]:first-child>[role=treeitem]]:pt-0',
			'not-pointer-coarse:[&_[data-slot=tree-item]:last-child:not([data-slot=tree-item]:not(:last-child)_*)>[role=treeitem]]:pb-0',
		],
		slots: {
			/**
			 * The root of an item: the box that holds the row and the group of the row.
			 * It is an item of the tree for the stacking of the `Mark` (`kasane.travel`).
			 * While the mark of a row in the item travels, the item goes under the
			 * other items, so their content paints over the mark. The item takes the
			 * rule and the row does not: the box of the item would paint over a row
			 * that goes under, and take the hover and the press of it. A nested item is
			 * not a flex item, so it is positioned to take the z-index. The group of
			 * the item follows the same rule (`group`).
			 */
			item: {
				base: ['relative', travel.under],
				slots: {
					/** The row of an item: the treeitem. */
					content: {
						base: [
							// Its check box reads the hover of the row (`group-hover/tree-item`).
							'group/tree-item',
							// The row is a stacking context, so its `Mark` paints over the hover wash
							// of the row and under the content of the row. Its item goes under the
							// other items while the mark travels (`item`).
							'relative isolate',
							...box,
							...disabled.base,
							rounded.lg,
							// The ring paints over the content, so the `Mark` of the row does not hide it.
							focus.overlay,
							'select-none',
							dan.text.body,
						],
						// A closed branch has the muted ink, so its children that do not show read
						// as held back. A leaf and an open branch have the strong ink.
						closed: {
							true: text.muted,
							false: text.default,
						},
						// A row that acts on a click takes the hover wash and the strong ink on
						// hover, and shows the pointer. A leaf and an open branch already have the
						// strong ink, so the wash is the sign of their hover. The wash paints under
						// the `Mark` of the current row. A row that does nothing on a click takes
						// none of these. A disabled row of that kind does nothing when enabled
						// too, so it does not show `not-allowed`.
						interactive: {
							true: [fg.hover, ...tint.hoverEnabled, ...cursor],
							false: '',
						},
						// A row with a chevron column hangs the column before its box (`hang`), so
						// the fill, the hover wash, and the ring start at the content after the
						// column. The labels keep their place. The space of the column stays a hit
						// area of the row (`narabi.nest.reach`). A leaf with a prefix has no
						// chevron column: the prefix takes its place, and it is in the box. A
						// tree with no branch and no prefix of a leaf has no column (`flat`).
						hung: {
							true: [nest.hang, nest.reach, ...flat.row],
							false: '',
						},
						// Forced colors map the text of each row to `CanvasText`, so the current
						// row also takes an underline there.
						current: {
							true: 'forced-colors:underline forced-colors:decoration-2',
							false: '',
						},
					},
					/** The `Mark` of the current row. It travels to the next current row of the tree. */
					mark: '-z-1',
					/**
					 * The content of a row, after its `Mark`: the label under the wash of the
					 * mark. It takes the strong ink on the mark from `data-marked`, so its
					 * ink splits at the edge of a mark that travels across it
					 * (`useMarkLabel`).
					 */
					body: [flex.row, 'flex-1 min-w-0', nest.gap, fg.marked],
				},
			},
			chevron,
			hang: [...hang, flat.hang],
			check: {
				base: check,
				slots: {
					mark,
				},
			},
			/**
			 * The prefix and suffix wrappers. The prefix is before the icon, and the
			 * suffix is after the label. The prefix of a leaf is in the chevron column
			 * (`lead`). The wrappers hold no control.
			 */
			affix: {
				base: [flex.row, 'flex-none'],
				slots: {
					lead,
				},
			},
			label: 'flex-1 truncate text-start',
			// A group has no clip of its own: its motion clips it only while its height
			// moves. The group is a block formatting context, so the margin of its
			// first child stays in the height that moves (`ugoki.collapse`).
			group: {
				/**
				 * The group of an item in the chain of last items has the bottom padding
				 * of its row at its top.
				 *
				 * The group is the second item of its item for the stacking of the `Mark`
				 * (`kasane.travel`). While a mark in the group travels, the group goes
				 * under the row of its item, so the content of the row paints over the
				 * mark. The box of the group would also paint over a nested item that
				 * goes under, and take the hover and the press of its row.
				 */
				base: [
					'flow-root relative',
					travel.under,
					'[[data-slot=tree-item]:last-child:not([data-slot=tree-item]:not(:last-child)_*)>&]:before:block',
					dan.space.tree.lead,
				],
				/**
				 * The start padding of a nested group when `indent` is enabled: one level
				 * of `narabi.nest`, the chevron column plus the row gap.
				 */
				indent: {
					true: nest.indent,
					false: '',
				},
			},
		},
		defaults: { closed: false, current: false, hung: false, indent: false, interactive: false },
	},
	{
		motion: collapse.fade,
		still: { ...collapse.fade, transition: instant },
		skeleton: { ...kokkaku.tree, row },
	},
)

/** The size scale of {@link Tree}: the steps of its icon, row, chevron, and gap. */
export const scale = defineScale(dan.size.icon.base, dan.size.row, dan.size.tree.mark, dan.gap.tree)
