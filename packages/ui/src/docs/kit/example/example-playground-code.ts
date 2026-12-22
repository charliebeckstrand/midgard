import type { ExampleCode } from '../../plugin/examples.ts'
import type { Slot, Span } from '../../plugin/playground-source.ts'
import { PARAMS, formatLiteral } from '../names.ts'
import type { Edits, Value } from './example-playground-fields.ts'

/** A value as code. A value for each breakpoint is an object. */
function printValue(value: Value): string {
	if (typeof value !== 'object') return formatLiteral(value)

	const entries = Object.entries(value).map(
		([bp, entry]) => `${/^\d/.test(bp) ? `'${bp}'` : bp}: ${formatLiteral(entry)}`,
	)

	return `{ ${entries.join(', ')} }`
}

/**
 * A prop as a JSX attribute. A string with a quote or an ampersand in it goes
 * in braces. JSX reads a character reference, such as `&amp;`, in a quoted
 * string, so the code would not give the string of the instance.
 */
function printAttribute(name: string, value: Value): string {
	if (value === true) return name

	if (typeof value !== 'string') return `${name}={${printValue(value)}}`

	return /["&]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`
}

/** The change that puts `text` in the place of `span`. A span of no length inserts the text. */
type Change = { span: Span; text: string }

/** The change that gives the prop `name` the value `value` at the slot of `key`. An omitted value removes the attribute. */
function toChange(
	code: string,
	key: string,
	{ at, separator, attributes }: Slot,
	name: string,
	value: Value | undefined,
): Change {
	const span = attributes[name] ?? ([at, at] as const)

	if (value === undefined) return { span, text: '' }

	if (key === PARAMS) return { span, text: ` = ${printValue(value)}` }

	// An attribute that the source has keeps the white space before it.
	const [space = separator] = code.slice(...span).match(/^\s+/) ?? []

	return { span, text: space + printAttribute(name, value) }
}

/**
 * The code of a playground with the values of its fields. Each edit changes
 * the attribute that the source has, or adds one after the last attribute of
 * its element.
 */
export function printCode({ code, slots = {} }: ExampleCode, edits: Edits): string {
	const changes = Object.entries(edits).flatMap(([key, values]) => {
		const slot = slots[key]

		return slot
			? Object.entries(values).map(([name, value]) => toChange(code, key, slot, name, value))
			: []
	})

	// The last change goes first, so a change moves no place of another change.
	// Of two inserts at one place, the last goes first too, so they keep their order.
	return changes
		.toReversed()
		.toSorted((a, b) => b.span[0] - a.span[0])
		.reduce(
			(printed, { span: [start, end], text }) =>
				printed.slice(0, start) + text + printed.slice(end),
			code,
		)
}
