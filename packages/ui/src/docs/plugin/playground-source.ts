import path from 'node:path'
import type { ESTree } from 'vite'
import { Visitor } from 'vite'
import { PARAMS } from '../kit/names.ts'
import type { Literal } from './api.ts'
import type { Insert } from './component-events.ts'
import type { ExampleModule } from './examples.ts'

// A playground is a plain example. Its file is the code that "Show code"
// shows, and it takes no props for the docs. The plugin finds each place where
// a field can set a prop. The live copy gets a spread at each place, and "Show
// code" writes the value of the field at the same place (`kit/example/example-playground-code.ts`).

/** A range of the source, from `start` to `end`. */
export type Span = readonly [start: number, end: number]

/**
 * The places of one element for the props that the fields set. The code of an
 * example is data in the browser, so a place is an index in the code.
 */
export type Slot = {
	/** Where a new attribute goes. */
	at: number
	/** The white space before a new attribute. */
	separator: string
	/** The range of each attribute that the source has, with the white space before it. */
	attributes: { readonly [prop: string]: Span }
}

/**
 * The {@link Slot} of the first element of each component of `ui` in a
 * playground, by its tag. {@link PARAMS} holds the parameters of the
 * playground, where the range of a name is the range of its default.
 */
export type Slots = { readonly [element: string]: Slot }

/**
 * The value of each attribute and each parameter in the source, by the key of
 * its slot. An attribute with a computed value is `null`, and so is a parameter
 * with no default.
 */
export type SourceValues = {
	readonly [element: string]: { readonly [prop: string]: Literal | null }
}

/** What the docs need from the source of a playground. */
export type PlaygroundSource = {
	/**
	 * The component whose props the fields set: the element with the name of the
	 * page, such as `Checkbox` for `checkbox`, else the first element. A page can
	 * name another (`FieldOptions` in `page-source.ts`).
	 */
	component: string
	slots: Slots
	values: SourceValues
	/** The code to insert, so that the live copy takes the edits of the fields. */
	inserts: readonly Insert[]
}

/** The parameter that gives the edits to the live copy of a playground (`kit/page.tsx`). */
const EDITS = '__edits'

/** The literal that `node` is, such as `'md'`, `-1`, or an attribute with no value, else `null`. */
function readLiteral(node: ESTree.Node | null): Literal | null {
	if (node === null) return true

	if (node.type === 'JSXExpressionContainer') return readLiteral(node.expression)

	if (node.type === 'UnaryExpression' && node.operator === '-') {
		const value = readLiteral(node.argument)

		return typeof value === 'number' ? -value : null
	}

	if (node.type !== 'Literal') return null

	const { value } = node

	return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
		? value
		: null
}

/** The slot of an element or of the parameters, and the value of each prop that the source gives it. */
type Place = { slot: Slot; values: { readonly [prop: string]: Literal | null } }

/** The {@link Place} of an element. */
function readElement(
	code: string,
	{ name, typeArguments, attributes }: ESTree.JSXOpeningElement,
): Place {
	const spans: { [prop: string]: Span } = {}

	const values: { [prop: string]: Literal | null } = {}

	const last = attributes.at(-1)

	// The start of the white space before `index`.
	const gap = (index: number) => code.slice(0, index).trimEnd().length

	for (const attribute of attributes) {
		if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') continue

		spans[attribute.name.name] = [gap(attribute.start), attribute.end]

		values[attribute.name.name] = readLiteral(attribute.value)
	}

	return {
		slot: {
			at: (last ?? typeArguments ?? name).end,
			separator: last ? code.slice(gap(last.start), last.start) : ' ',
			attributes: spans,
		},
		values,
	}
}

/** The {@link Place} of the parameters of a playground, such as `{ ratio = '1/1' }`. */
function readParams(file: string, param: ESTree.ParamPattern): Place {
	const spans: { [prop: string]: Span } = {}

	const values: { [prop: string]: Literal | null } = {}

	for (const property of param.type === 'ObjectPattern' ? param.properties : [param]) {
		if (property.type !== 'Property' || property.key.type !== 'Identifier') {
			throw new Error(`${file}: a playground takes each value that it reads by name, as { ratio }`)
		}

		const { key, value } = property

		spans[key.name] = [key.end, property.end]

		values[key.name] = value.type === 'AssignmentPattern' ? readLiteral(value.right) : null

		if (value.type === 'AssignmentPattern' && values[key.name] === null) {
			throw new Error(`${file}: the default of the parameter ${key.name} is a literal`)
		}
	}

	return { slot: { at: param.start + 1, separator: ' ', attributes: spans }, values }
}

/** The names that `program` imports from `ui`. */
function readUiNames(program: ESTree.Program): Set<string> {
	return new Set(
		program.body.flatMap((statement) =>
			statement.type === 'ImportDeclaration' && statement.source.value.startsWith('ui/')
				? statement.specifiers.map(({ local }) => local.name)
				: [],
		),
	)
}

/**
 * Reads the playground that a module exports. The folder of the module has the
 * name of the page.
 */
export function readPlayground({
	file,
	code,
	program,
	component: playground,
}: ExampleModule): PlaygroundSource {
	if (playground.type !== 'FunctionDeclaration') {
		throw new Error(`${file}: a playground exports a function as its default export`)
	}

	const names = readUiNames(program)

	const places = new Map<string, Place>()

	new Visitor({
		JSXOpeningElement(element) {
			if (element.start < playground.start || element.end > playground.end) return

			const tag = code.slice(element.name.start, element.name.end)

			if (names.has(tag) && !places.has(tag)) places.set(tag, readElement(code, element))
		},
	}).visit(program)

	const page = path.basename(path.dirname(file)).replaceAll('-', '')

	const tags = [...places.keys()]

	const component = tags.find((tag) => tag.toLowerCase() === page) ?? tags[0]

	if (component === undefined) throw new Error(`${file}: a playground renders a component of ui`)

	const inserts = [...places].map(([tag, { slot }]) => ({
		at: slot.at,
		text: ` {...${EDITS}?.[${JSON.stringify(tag)}]}`,
	}))

	const [param] = playground.params

	if (param) places.set(PARAMS, readParams(file, param))

	inserts.push(
		param
			? { at: param.start + 1, text: ` ${EDITS},` }
			: { at: code.indexOf('(', playground.start) + 1, text: `{ ${EDITS} }` },
	)

	return {
		component,
		slots: Object.fromEntries([...places].map(([key, { slot }]) => [key, slot])),
		values: Object.fromEntries([...places].map(([key, { values }]) => [key, values])),
		inserts,
	}
}
