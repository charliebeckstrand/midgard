import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, iro, kokkaku, sen } from '../kiso'

const { text } = iro
const { border } = sen

/**
 * The list is a grid in each orientation, and the orientations differ only in
 * their columns, the gutter of a term, and the padding and the divider beside
 * a term. `orientation` is a responsive axis: each of its values writes the
 * same properties, so a breakpoint replaces each one.
 *
 * The list projects its layout onto direct `dt` and `dd` children. Term and
 * details are static leaves that carry only their text styling, so neither
 * child reads context and both render in React Server Components. The
 * direct-child selectors keep a nested `<DescriptionList>` inside a `dd`
 * independent.
 *
 * Each `DescriptionTerm` and `DescriptionDetails` cell is a subgrid of its
 * one row, and its content box aligns to the first baseline of the row. A
 * subgrid of one row holds one item, so a raw `dt` or `dd` stays a block. The cells stretch to the row, so the divider on
 * the top edge of a cell stays straight when a badge makes one cell taller.
 * A horizontal term column takes the width of its longest term, to at most
 * half the list or `--spacing(48)`.
 *
 * `variant` sets two custom properties that the orientations read: the block
 * padding of a pair (`--ui-pair-y`) and the width of the divider
 * (`--ui-pair-rule`). A `separated` list pads only each side of each
 * divider. Thus the gap of the parent is the only space above and below the
 * list. A `plain` list has no divider, and each term after the first has
 * `pt-4` above it at `md`. The cells take their divider color from the list.
 *
 * The text and the block padding take the step of the nearest density scope.
 * Under its term, the details have `pt-1` at `md`. Only the last details of a
 * term pad their bottom, and only when a term follows, so the details of one
 * term stay together. The `pe-6` gutter of a horizontal term keeps one size at
 * each density step.
 *
 * Each of the details of a horizontal term takes a row of its own in the
 * second column. The term shares the row of the first one, so the bottom
 * padding of a term with more than one goes, because it makes a gap between them.
 */
const base = [
	'grid',
	dan.text.small,
	'[&>dt]:col-start-1',
	'[&>[data-slot=dl-term]]:grid [&>[data-slot=dl-term]]:grid-rows-subgrid',
	'[&>[data-slot=dl-details]]:grid [&>[data-slot=dl-details]]:grid-rows-subgrid',
	'[&>dd:has(+dt)]:pb-(--ui-pair-y) [&>dt:last-of-type]:pb-0 [&>dt:has(+dd+dd)]:pb-0',
	'[&>dd+dt]:border-t-(length:--ui-pair-rule)',
	'[&>dt]:[border-color:inherit] [&>dd]:[border-color:inherit]',
	dan.space.detail.top,
].join(' ')

export const k = defineKata(
	{
		base,
		variant: {
			separated: [
				dan.space.pair.y,
				'[&>dd+dt]:pt-(--ui-pair-y) [--ui-pair-rule:1px]',
				...border.color.default,
			],
			plain: ['[--ui-pair-y:0px] [--ui-pair-rule:0px]', dan.space.term.top],
		},
		/**
		 * The classes of each orientation. Tailwind scans whole class literals, and
		 * `ui/tailwind.css` lists each prefixed form in an `@source inline(...)` line.
		 */
		responsive: {
			orientation: {
				horizontal: [
					'grid-cols-[fit-content(min(50%,--spacing(48)))_minmax(0,1fr)]',
					'[&>dd]:col-start-2',
					'[&>dt]:pe-6 [&>dt]:pb-(--ui-pair-y)',
					'[&>dt+dd]:pt-0 [&>dd+dt+dd]:pt-(--ui-pair-y)',
					'[&>dd+dt+dd]:border-t-(length:--ui-pair-rule)',
				].join(' '),
				vertical: [
					'grid-cols-1',
					'[&>dd]:col-start-1',
					'[&>dt]:pe-0 [&>dt]:pb-0',
					'[&>dt+dd]:pt-(--ui-details-top) [&>dd+dt+dd]:pt-(--ui-details-top)',
					'[&>dd+dt+dd]:border-t-0',
				].join(' '),
			},
		},
		slots: {
			// A rung above muted, so a term holds against its details and does not compete with them.
			term: [...mode('text-zinc-600', 'dark:text-zinc-300'), 'font-medium'],
			details: text.default,
			/**
			 * The content of a term or of details: the one item of its subgrid, on the
			 * first baseline of the row. A long word, such as an id or a URL, breaks to
			 * stay in its column.
			 */
			content: 'self-baseline min-w-0 wrap-break-word',
		},
		defaults: { variant: 'separated' },
	},
	{ skeleton: kokkaku.descriptionList },
)

/** The `variant` of a description list. */
export type DescriptionListVariant = NonNullable<VariantProps<typeof k>['variant']>
