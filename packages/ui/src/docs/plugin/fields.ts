import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ESTree } from 'vite'
import { Visitor } from 'vite'
import type { Parser } from './examples.ts'
import { readExample } from './examples.ts'

/** The start of the id of a virtual module of API data, such as `virtual:docs/api/components/button`. */
const API_MODULE = 'virtual:docs/api/'

/** The component that an `<ExamplePlayground>` of a page shows. */
export type PlaygroundUse = {
	/** The barrel of the API data, such as `components/button`. */
	barrel: string
	/** The path of the playground module. */
	file: string
	/** The component whose props the fields set. */
	component: string
	/** The props that the playground module gives the component. */
	given: readonly string[]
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

/** The playground module that the `of` of an `<ExamplePlayground>` names. */
function readModule(file: string, program: ESTree.Program, node: ESTree.Node): string {
	const source = node.type === 'Identifier' ? findImport(program, node.name) : undefined

	if (!source?.startsWith('.')) {
		throw new Error(`${file}: the of of an <ExamplePlayground> names an imported playground module`)
	}

	return path.resolve(path.dirname(file), source)
}

/** The value of each named attribute of `element` that has one, by its name. */
function readAttributes(element: ESTree.JSXOpeningElement): Map<string, ESTree.Node> {
	const attributes = new Map<string, ESTree.Node>()

	for (const attribute of element.attributes) {
		if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') continue

		const { value } = attribute

		if (value) {
			attributes.set(
				attribute.name.name,
				value.type === 'JSXExpressionContainer' ? value.expression : value,
			)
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

			const module = readModule(file, program, of)

			const code = await readFile(module, 'utf8')

			const playground = readExample(parse(code, { lang: 'tsx' }), code, module)?.playground

			if (!playground)
				throw new Error(`${module}: an <ExamplePlayground> takes a playground module`)

			const named = attributes.get('component')

			const component = named?.type === 'Literal' ? String(named.value) : playground.component

			return {
				barrel: barrel.slice(API_MODULE.length),
				file: module,
				component,
				given: Object.keys(playground.values[component] ?? {}),
			}
		}),
	)
}
