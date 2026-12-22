/**
 * RadioCard kata: a bordered card that is the label of a radio. Checked, its
 * border and a soft wash take the accent color. Keyboard focus on the radio
 * puts a ring on the whole card. Disabled, it dims and does not take the pointer.
 * The radio in it takes the slots of the Radio kata.
 *
 * The cards of a RadioGroup take the `variant` of the group, which the group
 * writes as `data-variant`. An `outline` group joins its cards into one stack:
 * two cards share a border, and only the outer corners are round. A
 * `separated` group puts a gap between its cards.
 *
 * A group with more than one column (`columns`) is a grid of separated cards,
 * whatever its variant, because a joined stack has one column.
 */
import { mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, sen } from '../kiso'

const { cursor, disabled } = hannou
const { on, text } = iro
const { size } = ji
const { rounded, travel } = kasane
const { border } = sen

/**
 * The look of the cards of a RadioGroup, by the `variant` that the group
 * writes as `data-variant`. The classes are full literals, because the scanner
 * of Tailwind reads only literals.
 */
const variant = {
	outline: [
		'group-data-[variant=outline]/radio-group:not-first:-mt-px',
		'group-data-[variant=outline]/radio-group:not-first:rounded-t-none',
		'group-data-[variant=outline]/radio-group:not-last:rounded-b-none',
		// The checked card and the focused card draw their edge over the shared
		// borders of the cards beside them.
		'group-data-[variant=outline]/radio-group:has-checked:z-10',
		'group-data-[variant=outline]/radio-group:has-focus-visible:z-20',
	],
	/**
	 * The group puts the gap between the cards: a top margin in a stack
	 * (`dan.space.fieldset.card`), and the gap of the grid in columns.
	 */
	separated: [],
}

export const k = {
	root: [
		'group/radio-card relative flex items-start gap-3 p-4 text-start',
		rounded.lg,
		...border.default,
		...cursor,
		'transition-colors',
		...mode('has-checked:border-blue-600', 'dark:has-checked:border-blue-500'),
		...mode('has-checked:bg-blue-50', 'dark:has-checked:bg-blue-500/10'),
		...mode(
			'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-600',
			'dark:has-focus-visible:outline-focus-500',
		),
		// A scroll region, such as the body of a panel, clips its overflow, so there
		// the ring goes inside the card.
		'[[data-scroll-region]_&]:has-focus-visible:-outline-offset-2',
		'has-focus-visible:focus-hue',
		disabled.host,
		...Object.values(variant).flat(),
	],
	/** Moves the radio onto the first line of the title. */
	control: 'mt-0.5 shrink-0',
	content: 'flex min-w-0 flex-1 flex-col gap-1',
	title: [size.sm, 'font-medium', ...text.default],
	/**
	 * The muted rung of a wash, because the checked card has a wash. The muted
	 * rung of the page misses the text floor on it.
	 */
	description: [size.sm, ...on.wash.muted, ...on.glass],
	variant,
	/**
	 * The classes of a RadioGroup for its cards: the named group that the
	 * variant classes of a card read, and the gap of a separated group. The group
	 * is a stacking context, so a row that goes over its siblings while the disc
	 * travels stays under the content around the group.
	 */
	group: ['group/radio-group', travel.group, dan.space.fieldset.card],
} as const

/** The look of the cards of a RadioGroup. */
export type RadioCardVariant = keyof typeof variant
