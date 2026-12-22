import type { IntlShape } from 'ui/primitives/intl'
import { defineMessages } from '../../primitives/intl/intl-messages.ts'
import type { Literal } from '../plugin/api.ts'
import { humanize } from './humanize.ts'

// The docs show some names from the source as text: the title of an example
// from its file name, the name of a tab from the `TABS` of its page, and the
// label and the options of a field of a playground from the name and the
// values of its prop.

/** The file name of the playground of a page or a tab, and the id of its heading. */
export const PLAYGROUND = 'playground'

/**
 * The key of the parameters of a playground, next to the tags of its elements
 * (`plugin/playground-source.ts`). It is no tag.
 */
export const PARAMS = ''

/**
 * The id of the heading of each state that `ExampleState` shows, by the prop
 * that sets the state. The id is the file name that a written example of the
 * state has (CONVENTIONS.md §13.14), so the title, the anchor, and the order
 * of the state are the same for a written example and for a derived one.
 */
export const STATE_IDS = {
	disabled: 'disabled',
	readOnly: 'read-only',
	animate: 'animated',
} as const

/** A state that `ExampleState` shows: a boolean prop of the component of a playground. */
export type ExampleStateProp = keyof typeof STATE_IDS

const messages = defineMessages({
	playground: {
		id: 'docs.example.playground',
		defaultMessage: 'Playground',
		description:
			'The heading of the first example of a page, where the reader changes the props of the component to see the result.',
	},
})

/**
 * The English names of the size steps, which `humanize` cannot give from the
 * values, by value.
 */
const SIZE_NAMES: Readonly<Record<string, string>> = {
	xs: 'Extra small',
	sm: 'Small',
	md: 'Medium',
	lg: 'Large',
	xl: 'Extra large',
}

/**
 * The title of the example `id`. The title of a playground is the same on
 * each page.
 *
 * @param id - The id of the heading of the example, such as `with-icon`.
 * @param title - The English title, such as "With icon".
 */
export function exampleTitle(intl: IntlShape, id: string, title: string): string {
	if (id === PLAYGROUND) return intl.formatMessage(messages.playground)

	return title
}

/** The path part of a tab: `Server grouping` gives `server-grouping`. */
export function toSlug(tab: string): string {
	return tab.toLowerCase().replaceAll(' ', '-')
}

/**
 * A literal as code, with a string in single quotes: `md` gives `'md'`, and `2`
 * gives `2`. A string with a character to escape is in double quotes: `It's`
 * gives `"It's"`.
 */
export function formatLiteral(value: Literal): string {
	if (typeof value !== 'string') return String(value)

	return /['\\\n]/.test(value) ? JSON.stringify(value) : `'${value}'`
}

/** The English text of the option `value`: `bottom-start` gives "Bottom start", and `xs` gives "Extra small". */
export function formatValue(value: string): string {
	const name = Object.hasOwn(SIZE_NAMES, value) ? SIZE_NAMES[value] : undefined

	return name ?? humanize(value)
}
