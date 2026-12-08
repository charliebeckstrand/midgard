/**
 * Query-builder kata: the unit of the `<QueryBuilder>` rule editor. The root
 * slot `base` is the container, and its ring shows the validation state of
 * the builder. `group` is a condition box, and its `nested` axis frames a
 * group inside another group. `rule` is a rule row, and `remove` is its remove
 * control. `value` is the fixed text that stands in for the
 * input of an operator with no value, and `actions` is the action cluster.
 * `parts` is the row of the parts of a rule, and `parts.item` and
 * `parts.range` size each part. The parts of a builder that reorders nest under
 * `sortable`: `sortable` is a node, and `sortable.list`, `sortable.handle`,
 * `sortable.node`, `sortable.separator`, and `sortable.copy` are the other
 * parts.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, sen } from '../kiso'

const { disabled, grab } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex, nest } = narabi
const { border, focus, forced } = sen

/**
 * The validation ring of the root: red, amber, or green, from the `data-*`
 * state that a bound Form field or an enclosing Field gives. Forced colors
 * remove the ring, so an invalid root takes the outline of `forced.invalid`.
 */
const validation = [
	'data-invalid:ring-2 data-warning:ring-2 data-valid:ring-2',
	...mode('data-invalid:ring-red-600', 'dark:data-invalid:ring-red-500'),
	'data-warning:ring-amber-600',
	'data-valid:ring-green-600',
	...forced.invalid.outset,
]

/** A part of a `vertical` rule, which stacks at full width. */
const stacked = 'min-w-auto flex-initial'

/** The two inputs of `narabi.nest`: the grip column and the gap after it. */
const nestInputs = '[--nest-mark:--spacing(6)] [--nest-gap:--spacing(1.5)]'

export const k = defineKata({
	/**
	 * The root sets the two inputs of `narabi.nest` for a builder that
	 * reorders: the grip column (`--nest-mark`) and the gap after it
	 * (`--nest-gap`). The grip, the row gap, and the start of a separator read
	 * them.
	 */
	base: [flex.col, dan.gap.scale.md, 'p-3', border.default, rounded.lg, nestInputs, ...validation],
	slots: {
		/**
		 * A nested group that a pointer drag from another group moves its node into
		 * (`data-over`) steps its fill up one rung, so the drop target shows. Forced
		 * colors remove the fill, so there the drop target draws an outline. The
		 * root is the whole builder, so it shows no drop target.
		 */
		group: {
			base: [flex.col, dan.gap.scale.md],
			nested: {
				true: [
					'p-3',
					...mode('bg-zinc-50', 'dark:bg-zinc-900/40'),
					...mode('data-over:bg-zinc-100', 'dark:data-over:bg-zinc-800/70'),
					'forced-colors:data-over:outline-solid forced-colors:data-over:outline-2',
					'forced-colors:data-over:-outline-offset-2 forced-colors:data-over:outline-[Highlight]',
					border.default,
					rounded.lg,
				],
				false: '',
			},
		},
		rule: ['p-2.5', border.default, rounded.lg],
		/**
		 * The field, operator, and value of a rule share the row from a zero basis.
		 * A range value holds two number inputs, each with its steppers, so it
		 * takes two shares. The minimum width lets a part shrink past the intrinsic
		 * width of an input, so the shares hold. It also keeps the text of a part
		 * readable in a container that sizes to its content, where the equal shares
		 * otherwise cut the longest text. The row wraps a part that cannot get its
		 * minimum to a new line. In a `vertical` rule the parts stack. `orientation`
		 * is a responsive axis, and each of its values writes the same properties.
		 */
		parts: {
			responsive: { orientation: { vertical: 'flex-nowrap', horizontal: 'flex-wrap' } },
			slots: {
				/** A part of a rule. Its width is `w-full`: in a row, the zero basis of `flex-1` decides it. */
				item: {
					base: 'w-full',
					responsive: {
						orientation: { vertical: stacked, horizontal: 'min-w-32 flex-1' },
					},
				},
				/** A range value, which takes two shares of the row. */
				range: {
					base: 'w-full',
					responsive: {
						orientation: { vertical: stacked, horizontal: 'min-w-48 flex-2' },
					},
				},
			},
		},
		remove: 'flex-none',
		value: ['px-3', size.sm, ...text.muted],
		actions: [flex.row, dan.gap.scale.sm],
		/**
		 * A node of a builder that reorders. A held node sits over its neighbors on
		 * an opaque surface, so the nodes it passes do not show through it. The
		 * copy of a node under the pointer (`sortable.copy`) has the same look.
		 * Forced colors
		 * remove the shadow and repaint the surface, so an outline shows the held
		 * node.
		 */
		sortable: {
			base: [
				'flex items-start',
				nest.gap,
				'data-lifted:relative data-lifted:z-10',
				'data-lifted:rounded-lg data-lifted:shadow-lg',
				...mode('data-lifted:bg-white', 'dark:data-lifted:bg-zinc-900'),
				'forced-colors:data-lifted:outline-solid forced-colors:data-lifted:outline-2',
				'forced-colors:data-lifted:outline-offset-2 forced-colors:data-lifted:outline-[Highlight]',
			],
			slots: {
				/** The children of a group that reorders: a column with the gap of the group. */
				list: [flex.col, dan.gap.scale.md],
				/**
				 * The grip centers on the first control line of a rule at each density
				 * step (`dan.space.query.grip`). Beside a group, it sits at the same
				 * height. The grip holds the focus of a held node, so it takes the lift
				 * accent in the shape of its own focus ring.
				 */
				handle: {
					base: [
						dan.space.query.grip,
						flex.row,
						nest.mark,
						'h-(--nest-mark) justify-center',
						rounded.md,
						...grab.grip,
						...focus.ring,
						...disabled.base,
					],
					held: { true: focus.lifted.outline, false: '' },
				},
				node: 'min-w-0 flex-1',
				/**
				 * The button of the move menu, after the node. It centers on the first
				 * control line of a rule, as the grip does.
				 */
				menu: [dan.space.query.grip, 'h-(--nest-mark) flex-none'],
				/**
				 * The AND/OR between two nodes aligns with the nodes: one `nest.indent`
				 * past the grip and the gap. It keeps its place through a drag, and the
				 * nodes move past it.
				 */
				separator: nest.indent,
				/**
				 * The host of the copy of a node that the overlay draws under the
				 * pointer, with the look of a held node. The overlay is outside the
				 * root, so the host sets the inputs of `narabi.nest` again.
				 */
				copy: [
					nestInputs,
					'rounded-lg shadow-lg',
					...mode('bg-white', 'dark:bg-zinc-900'),
					'forced-colors:outline-solid forced-colors:outline-2',
					'forced-colors:outline-offset-2 forced-colors:outline-[Highlight]',
				],
			},
		},
	},
	defaults: { nested: false, held: false },
})
