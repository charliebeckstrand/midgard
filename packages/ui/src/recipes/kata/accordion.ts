import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, kasane, kokkaku, narabi, sen, ugoki } from '../kiso'

const { cursor, disabled, fg } = hannou
const { text } = iro
const { rounded } = kasane
const { flex } = narabi
const { border, divider, focus } = sen
const { collapse, css } = ugoki

/**
 * The box of an item header: the axis, the gap, the padding, and the text. The
 * skeleton header takes the same box, so the two boxes match.
 */
const header = [
	'w-full',
	flex.row,
	'justify-between',
	dan.gap.scale.sm,
	dan.space.accordion.header,
	dan.text.body,
]

export const k = defineKata(
	{
		base: flex.col,
		variant: {
			separated: dan.gap.scale.xs,
			outline: ['overflow-hidden', rounded.lg, ...border.default, ...divider.between],
			plain: divider.between,
		},
		slots: {
			item: {
				base: [
					// Content in the item can read the `data-open` of the item through this group.
					'group/accordion-item',
					// The item rings while its own header button has keyboard focus. A nested
					// accordion is in the panel, so the focus of a nested header does not ring the
					// item.
					...focus.within.heading,
				],
				variant: {
					separated: ['overflow-hidden', rounded.lg, ...border.default],
					outline: ['first:rounded-t-[inherit]', 'last:rounded-b-[inherit]'],
					plain: '',
				},
			},
			trigger: [
				...header,
				// The open look reads the `aria-expanded` of the button itself, and the
				// indicator reads it through this group. A button cannot hold a button, so
				// an open outer item does not give its look to a nested header.
				'group/accordion-trigger',
				text.muted,
				fg.hover,
				'text-start',
				...fg.expanded,
				// The item draws the focus ring, and its forced-colors outline.
				'focus-visible:outline-none',
				...disabled.base,
				...cursor,
				// The open header of an accordion that is not collapsible has
				// `aria-disabled`: a press does not close it. Thus it shows the default
				// cursor. The `enabled` term makes the rule stop on a disabled item, which
				// keeps `not-allowed`.
				'aria-disabled:enabled:cursor-default',
			],
			// The text of the header. The item clips its overflow for its rounded edge,
			// so a token wider than the item, such as a long component name, breaks, as
			// in the body of a card. The label can shrink below that token, which keeps
			// the indicator in the item.
			label: ['flex-1', 'min-w-0', 'wrap-break-word'],
			indicator: [
				'shrink-0',
				css.transform,
				css.collapse,
				'group-aria-expanded/accordion-trigger:rotate-180',
			],
			// The panel adds nothing to the intrinsic width of the accordion. A host that
			// fits its content thus keeps one width while a section opens and closes, and
			// the text of an open panel wraps at that width. A block host sets the width
			// itself, so there nothing changes. The panel has no clip of its own: its
			// motion clips it only while its height moves. The panel is a block
			// formatting context, so the margin of its first child stays in the height
			// that moves (`ugoki.collapse`).
			panel: ['contain-inline-size', 'flow-root'],
			body: [
				dan.space.accordion.body.x,
				dan.space.accordion.body.bottom,
				'pt-0',
				dan.text.body,
				text.muted,
			],
		},
		defaults: { variant: 'separated' },
	},
	{ motion: collapse.fade, header, skeleton: kokkaku.accordion },
)

/** Recipe variant props for {@link Accordion}: the styling axes its kata exposes (`variant`), for consumers composing custom slots. */
export type AccordionVariants = Omit<VariantProps<typeof k>, 'variant'> & {
	/**
	 * How the items stand apart: as separate boxes, in one outlined box, or as
	 * plain rows with dividers.
	 * @defaultValue 'separated'
	 */
	variant?: VariantProps<typeof k>['variant']
}
/** Recipe variant props for an {@link Accordion} item: its styling axes (`variant`), for consumers composing custom slots. */
export type AccordionItemVariants = {
	/** The style of the item, which matches the `variant` of its accordion. @defaultValue 'separated' */
	variant?: VariantProps<typeof k>['variant']
}
