/**
 * Kanban kata: the unit of the `<Kanban>` board, its columns, and cards. A
 * column and a card are each a `Card`, so the card kata gives their padding,
 * radius, and outline, and each steps with density. This kata adds the layout
 * and the drag states on top. The root slot is the board. The `column` slot
 * holds `base`, `handle`, `header`, `title`, `body`, and `empty`, and
 * `column.base` marks the column a card is over, a column that refuses the card, and a dragged column. The `card` slot holds `base`, whose `lifted` axis
 * raises a lifted card, the `content` column, the `active` clone of a dragged
 * card, and the `handle`, whose `lifted` axis marks a lifted card. `skeleton` is
 * the form of the lines of the `KanbanCardSkeleton`.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, kokkaku, narabi, omote, sen } from '../kiso'

const { disabled, grab } = hannou
const { on, text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { rail } = omote
const { focus, forced } = sen

export const k = defineKata(
	{
		// While the columns overflow, the edge with more columns behind it fades, and
		// the board is a tab stop with an inset ring.
		base: ['flex', dan.gap.scale.lg, 'items-stretch', 'min-h-0', ...rail],
		slots: {
			// The column is a `Card` with the `tint` fill. A dragged card from another
			// column (`data-over`) darkens its outline to 3:1 against the page
			// (WCAG 1.4.11), so the outline alone shows the drop target. In light, the
			// fill also steps up. In dark, the fill stays at the tint, because a
			// heavier fill puts `on.wash.muted` in the header under text AA. Forced
			// colors remove the fill and give each outline one color, so there the
			// drop target draws the outline of `forced.drop`.
			column: {
				base: [
					flex.col,
					dan.gap.scale.sm,
					'w-72 shrink-0',
					...mode(
						'data-over:bg-zinc-950/10 data-over:outline-zinc-950/50',
						'dark:data-over:bg-white/10 dark:data-over:outline-white/40',
					),
					...forced.drop.over,
					// The column under a dragged card that it refuses turns red. The cursor
					// of the drag also shows it (`use-sortable-context`).
					...mode(
						'data-refused:bg-red-600/10 data-refused:outline-red-600',
						'dark:data-refused:bg-red-500/15 dark:data-refused:outline-red-500',
					),
					// The dragged column passes over the columns that it moves. The tint is
					// translucent, so an opaque fill of the same tone hides them.
					'data-dragging:z-10 data-dragging:shadow-lg',
					...mode('data-dragging:bg-zinc-100', 'dark:data-dragging:bg-zinc-800'),
					...forced.lift.inset.dragging,
				],
				lifted: { true: focus.lifted.raise, false: '' },
				slots: {
					// The only drag surface of a column, in its header.
					handle: {
						base: [
							flex.row,
							'size-6 shrink-0 justify-center',
							rounded.md,
							...grab.grip,
							focus.ring,
						],
						lifted: { true: focus.lifted.outline, false: '' },
					},
					header: [flex.row, dan.gap.scale.sm, size.md, text.default, 'font-semibold'],
					// The title is the trigger of its truncation reveal, so `block` restates its
					// display box over the `inline-flex` of the tooltip trigger.
					title: ['block flex-1', 'min-w-0 truncate'],
					// A disabled board dims each body as one box, not each card in it. WebKit
					// does not repaint a card in the scroll box of the body while the opacity
					// of the card goes down from 1. Thus the card stays bright and then jumps.
					body: [
						flex.col,
						'flex-1',
						dan.gap.scale.xs,
						'overflow-y-auto',
						focus.inset,
						...disabled.base,
					],
					// `on.wash.muted`, not `muted`: the empty message sits on the tint fill of
					// the column Card, which `muted` is not legal over. See `iro/ramp.ts`.
					empty: [flex.row, 'justify-center', 'min-h-16', size.sm, on.wash.muted],
				},
			},
			// The card is a `Card` with the `surface` fill. It holds its handle at its
			// start edge, centered on its height, and the `card.content` column beside it.
			// A card holds no media, so it does not clip: the focus ring of the handle
			// stays whole at each density step.
			card: {
				base: [
					'overflow-visible',
					flex.row,
					dan.gap.scale.xs,
					size.sm,
					text.default,
					'transition-shadow',
					'data-readonly:cursor-default data-disabled:cursor-not-allowed',
				],
				// The card raises while the keyboard lifts it.
				lifted: { true: focus.lifted.raise, false: '' },
				slots: {
					// Each child of the card other than its handle, in one column.
					content: [flex.col, 'flex-1', 'min-w-0', dan.gap.scale.xs],
					// The clone of a dragged card in the drag overlay. Forced colors remove
					// the shadow, so there the clone draws the outline of `forced.lift`.
					active: ['z-10 shadow-lg opacity-95', ...forced.lift.inset.held],
					handle: {
						// The only drag surface of an interactive card, and its keyboard stop.
						base: [
							flex.row,
							'size-6 shrink-0 justify-center',
							rounded.md,
							...grab.grip,
							focus.ring,
						],
						// The handle holds the focus of a lifted card, so it takes the accent in
						// the shape of its own focus ring.
						lifted: { true: focus.lifted.outline, false: '' },
					},
				},
			},
		},
	},
	{ skeleton: kokkaku.kanban },
)
