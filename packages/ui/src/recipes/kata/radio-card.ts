/**
 * RadioCard kata: a bordered card that is the label of a radio. Checked, its
 * border and a soft wash take the accent color. Keyboard focus on the radio
 * puts a ring on the whole card. Disabled, it dims and does not take the pointer.
 * The radio in it takes the slots of the Radio kata.
 */
import { mode } from '../../core/recipe'
import { hannou, iro, ji, kasane, sen } from '../kiso'

const { cursor, disabled } = hannou
const { on, text } = iro
const { size } = ji
const { rounded } = kasane
const { border } = sen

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
			'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-600',
			'dark:has-focus-visible:outline-blue-500',
		),
		disabled.host,
	],
	/** Moves the radio onto the first line of the title. */
	control: 'mt-0.5 shrink-0',
	content: 'flex min-w-0 flex-1 flex-col gap-1',
	title: [size.sm, 'font-medium', ...text.default],
	/**
	 * The muted rung of a wash, because the checked card has a wash. The muted
	 * rung of the page misses the text floor on it.
	 */
	description: [size.sm, ...on.wash.muted],
} as const
