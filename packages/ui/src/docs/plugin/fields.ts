import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ESTree } from 'vite'
import { Visitor } from 'vite'
import type { CatalogEntry } from '../../../scripts/intl/catalog.ts'
import { getOrCompute } from '../../utilities/get-or-compute.ts'
import type { Field, Free } from '../kit/example/example-playground-fields.ts'
import { buildFields, readPlaygroundProps } from '../kit/example/example-playground-fields.ts'
import { humanize, isWord } from '../kit/humanize.ts'
import { formatValue, toPropId } from '../kit/names.ts'
import type { BarrelApi, Literal, PropApi } from './api.ts'
import type { Parser } from './examples.ts'
import { readExample } from './examples.ts'
import { findRouteFiles } from './pages.ts'

/** Reads the API data of the barrel `src/<barrel>`, as an `ApiExtractor` does. */
export type Extract = (barrel: string) => Promise<BarrelApi>

/** The start of the id of a virtual module of API data, such as `virtual:docs/api/components/button`. */
const API_MODULE = 'virtual:docs/api/'

/** A value that an `<ExamplePlayground>` attribute gives in the source. */
type Data = Literal | readonly Data[] | { readonly [key: string]: Data }

/** What an `<ExamplePlayground>` of a page gives its fields. */
export type PlaygroundUse = {
	/** The barrel of the API data, such as `components/button`. */
	barrel: string
	/** The path of the playground module. */
	file: string
	/** The component of the playground module. */
	component: string
	/** The component of each prop that the playground module gives to a part, by the name of the prop. */
	parts: { [prop: string]: string }
	omit: string[]
	values: { [prop: string]: Literal[] }
	free: Free
}

/** The module that `name` is imported from in `program`, or `undefined`. */
function findImport(program: ESTree.Program, name: string): string | undefined {
	for (const statement of program.body) {
		if (statement.type !== 'ImportDeclaration') continue

		if (statement.specifiers.some(({ local }) => local.name === name)) {
			return String(statement.source.value)
		}
	}

	return undefined
}

/**
 * The initial value of the top-level `const` named `name` in `program`, with
 * or without `export`, or `undefined`.
 */
export function findConst(program: ESTree.Program, name: string): ESTree.Expression | undefined {
	for (const statement of program.body) {
		const declaration =
			statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement

		if (declaration?.type !== 'VariableDeclaration') continue

		for (const { id, init } of declaration.declarations) {
			if (id.type === 'Identifier' && id.name === name && init) return init
		}
	}

	return undefined
}

/**
 * The data that `node` gives: a literal, an array, or an object of them. A name
 * gives the exported constant of the module that `file` imports it from, such
 * as a list of values that a playground and an example share. It throws for any
 * other node, because the extraction cannot read it.
 */
async function readData(
	parse: Parser,
	file: string,
	program: ESTree.Program,
	node: ESTree.Node,
): Promise<Data> {
	if (node.type === 'Literal' && node.value !== null && typeof node.value !== 'object') {
		return node.value as Literal
	}

	if (node.type === 'ArrayExpression') {
		return Promise.all(
			node.elements.map((element) => {
				if (!element || element.type === 'SpreadElement') {
					throw new Error(`${file}: an <ExamplePlayground> list holds only values`)
				}

				return readData(parse, file, program, element)
			}),
		)
	}

	if (node.type === 'ObjectExpression') {
		const entries = await Promise.all(
			node.properties.map(async (property) => {
				if (property.type !== 'Property' || property.key.type !== 'Identifier') {
					throw new Error(`${file}: an <ExamplePlayground> object holds only named values`)
				}

				return [property.key.name, await readData(parse, file, program, property.value)] as const
			}),
		)

		return Object.fromEntries(entries)
	}

	if (node.type === 'Identifier') {
		const source = findImport(program, node.name)

		if (source?.startsWith('.')) {
			const target = path.resolve(path.dirname(file), source)

			const imported = parse(await readFile(target, 'utf8'), { lang: 'tsx' })

			const init = findConst(imported, node.name)

			if (init) return readData(parse, target, imported, init)
		}
	}

	throw new Error(
		`${file}: an <ExamplePlayground> attribute gives a literal, a list, an object, or an exported constant of a local module`,
	)
}

/** The playground module that the `of` of an `<ExamplePlayground>` names. */
function readModule(file: string, program: ESTree.Program, node: ESTree.Node): string {
	const source = node.type === 'Identifier' ? findImport(program, node.name) : undefined

	if (!source?.startsWith('.')) {
		throw new Error(`${file}: the of of an <ExamplePlayground> names an imported playground module`)
	}

	return path.resolve(path.dirname(file), source)
}

/**
 * The component that the playground module `file` spreads its props onto,
 * and the component of each prop that it gives to a part.
 */
async function readComponent(
	parse: Parser,
	file: string,
): Promise<Pick<PlaygroundUse, 'component' | 'parts'>> {
	const code = await readFile(file, 'utf8')

	const spread = readExample(parse(code, { lang: 'tsx' }), code, file)?.spread

	if (!spread) throw new Error(`${file}: a playground module spreads its props onto a component`)

	const parts = Object.entries(spread.parts).map(([part, { component }]) => [part, component])

	return { component: spread.component, parts: Object.fromEntries(parts) }
}

/** The expression of each named attribute of `element` that holds an expression, by its name. */
function readAttributes(element: ESTree.JSXOpeningElement): Map<string, ESTree.Node> {
	const attributes = new Map<string, ESTree.Node>()

	for (const attribute of element.attributes) {
		if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') continue

		const { value } = attribute

		if (
			value?.type === 'JSXExpressionContainer' &&
			value.expression.type !== 'JSXEmptyExpression'
		) {
			attributes.set(attribute.name.name, value.expression)
		}
	}

	return attributes
}

/** Each `<ExamplePlayground>` of the page or the tab module `file`. */
export async function readPlaygrounds(parse: Parser, file: string): Promise<PlaygroundUse[]> {
	const program = parse(await readFile(file, 'utf8'), { lang: 'tsx' })

	const elements: ESTree.JSXOpeningElement[] = []

	new Visitor({
		JSXOpeningElement(element) {
			if (element.name.type === 'JSXIdentifier' && element.name.name === 'ExamplePlayground') {
				elements.push(element)
			}
		},
	}).visit(program)

	return Promise.all(
		elements.map(async (element) => {
			const attributes = readAttributes(element)

			const api = attributes.get('api')

			const barrel = api?.type === 'Identifier' ? findImport(program, api.name) : undefined

			const of = attributes.get('of')

			if (!barrel?.startsWith(API_MODULE) || !of) {
				throw new Error(
					`${file}: an <ExamplePlayground> takes an imported playground and its API data`,
				)
			}

			const read = async (name: string) => {
				const node = attributes.get(name)

				return node ? readData(parse, file, program, node) : undefined
			}

			const [omit = [], values = {}, free = {}] = await Promise.all([
				read('omit'),
				read('values'),
				read('free'),
			])

			const module = readModule(file, program, of)

			return {
				barrel: barrel.slice(API_MODULE.length),
				file: module,
				...(await readComponent(parse, module)),
				omit: omit as string[],
				values: values as PlaygroundUse['values'],
				free: free as Free,
			}
		}),
	)
}

/** A field that a page shows, and the component that the field sets. */
type Shown = { field: Field; component: string }

/**
 * Each field that an `<ExamplePlayground>` of a page or a tab shows, from the same
 * builder that the playground renders with (`kit/example/example-playground-fields.ts`).
 */
async function findFields(docs: string, parse: Parser, extract: Extract): Promise<Shown[]> {
	const files = findRouteFiles(docs)

	const uses = (await Promise.all(files.map((file) => readPlaygrounds(parse, file)))).flat()

	const apis = new Map<string, Promise<BarrelApi>>()

	const shown: Shown[] = []

	// One barrel at a time, because the extraction waits on one TypeScript server.
	for (const use of uses) {
		const api = await getOrCompute(apis, use.barrel, extract)

		let props: PropApi[]

		try {
			props = readPlaygroundProps(api, use.component, use.parts)
		} catch (error) {
			throw new Error(`docs: the playground ${use.file} of ${use.barrel} has no props`, {
				cause: error,
			})
		}

		// The step only sets the default of a density field, which is no label.
		for (const field of buildFields(props, use.omit, use.values, use.free, 'md')) {
			const part = Object.hasOwn(use.parts, field.name) ? use.parts[field.name] : undefined

			shown.push({ field, component: part ?? use.component })
		}
	}

	return shown
}

/** The values of a field that get an option entry: each word, also in a value for each breakpoint. */
function wordValues(field: Field): string[] {
	if (field.kind !== 'choice') return []

	return field.values
		.flatMap((value) => (typeof value === 'object' ? Object.values(value) : [value]))
		.filter(isWord)
}

/**
 * The catalog entries of the fields of the playgrounds: the label of each
 * field, from the name of its prop, and each option of a field that is a
 * word, from its value. The entries come from the fields that each
 * `<ExamplePlayground>` renders, so a field has an entry only when a page shows it. A
 * label and an option have no descriptor in the source.
 */
export async function fieldEntries(
	docs: string,
	parse: Parser,
	extract: Extract,
): Promise<Record<string, CatalogEntry>> {
	// The English text of each entry, and the components that show it, by message id.
	const entries = new Map<string, { text: string; note: string; components: Set<string> }>()

	const add = (id: string, text: string, note: string, component: string) =>
		getOrCompute(entries, id, () => ({ text, note, components: new Set<string>() })).components.add(
			component,
		)

	for (const { field, component } of await findFields(docs, parse, extract)) {
		const { name } = field

		add(
			toPropId(name),
			humanize(name),
			`The label of a field of a playground in the docs. The field sets the prop ${name} of`,
			component,
		)

		for (const value of wordValues(field)) {
			add(
				toPropId(name, value),
				formatValue(value),
				`An option of the ${humanize(name)} field of a playground in the docs. It sets the prop ${name} to '${value}' on`,
				component,
			)
		}
	}

	return Object.fromEntries(
		[...entries].map(([id, { text, note, components }]) => [
			id,
			{ defaultMessage: text, description: `${note} ${[...components].toSorted().join(', ')}.` },
		]),
	)
}
