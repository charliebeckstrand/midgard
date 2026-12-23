import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import type { ESTree } from 'vite'
import { normalizePath } from 'vite'
import type { ShikiHighlight } from '../../components/code/code-shiki-highlighter.ts'
import { DEFAULT_LANG, DEFAULT_THEME, trimBlankLines } from '../../components/code/code-snippet.ts'
import { PLAYGROUND } from '../kit/names.ts'
import type { Slots } from './playground-source.ts'
import { readPlayground } from './playground-source.ts'

/** The code of an example: the source of its file, and the markup that `CodeBlock` paints. */
export type ExampleCode = {
	code: string
	/**
	 * The highlight of `code` for `primeCodeBlock`, with the language and the
	 * theme of `CodeBlock`: the markup, and the background and the type of the theme.
	 */
	highlight: ShikiHighlight
	/** For a playground, the places in `code` for the props that its fields set. */
	slots?: Slots
}

/** Highlights `code` with Shiki, as `highlightShiki` does. */
export type Highlight = (code: string, lang: string, theme: string) => Promise<ShikiHighlight>

/** Parses TSX, as the `parse` of a plugin context does. */
export type Parser = (code: string, options: { lang: 'ts' | 'tsx' }) => ESTree.Program

/**
 * The public id of the code module of a folder in `pages`. The module holds
 * the code of each example in the folder, so a page or a tab loads one code
 * module for all of its examples.
 */
export const CODE = 'virtual:docs/code/'

/** The path of `file` in `pages`, such as `components/tabs/basic.tsx`, which names the Actions of the example. */
export function toPageFile(pages: string, file: string): string {
	return normalizePath(path.relative(pages, file))
}

/**
 * The key of the example at `file` in the modules and in the code of its page,
 * and the id of its heading: the name of the file.
 */
export function toCodeKey(file: string): string {
	return path.basename(file, '.tsx')
}

/** An example module of a folder. */
export type ExampleModule = {
	/** The absolute path. */
	file: string
	code: string
	program: ESTree.Program
	/** The default export. */
	component: ESTree.ExportDefaultDeclaration['declaration']
}

/** The example module at `file`, or `undefined` for a TSX file with no default export, such as a part that examples share. */
export function readModule(
	program: ESTree.Program,
	code: string,
	file: string,
): ExampleModule | undefined {
	const exported = program.body.find((node) => node.type === 'ExportDefaultDeclaration')

	return exported && { file, code, program, component: exported.declaration }
}

/**
 * The example modules of `folder`, by {@link toCodeKey}, in name order
 * ({@link readModule}).
 */
export async function readModules(
	folder: string,
	parse: Parser,
): Promise<Map<string, ExampleModule>> {
	const names = (await readdir(folder)).filter((name) => name.endsWith('.tsx')).toSorted()

	const modules = await Promise.all(
		names.map(async (name): Promise<[string, ExampleModule][]> => {
			const file = path.join(folder, name)

			const code = await readFile(file, 'utf8')

			const module = readModule(parse(code, { lang: 'tsx' }), code, file)

			return module ? [[toCodeKey(name), module]] : []
		}),
	)

	return new Map(modules.flat())
}

/**
 * The modules of `pages` that the module at `file` imports, from
 * {@link toPageFile}. The docs plugin labels the JSX of each, so its calls go
 * to the Actions of the file that holds the JSX.
 */
export function readPageImports(program: ESTree.Program, file: string, pages: string): string[] {
	return program.body.flatMap((statement) => {
		if (statement.type !== 'ImportDeclaration' || !statement.source.value.startsWith('.')) return []

		const target = path.resolve(path.dirname(file), statement.source.value)

		return target.endsWith('.tsx') && target.startsWith(`${pages}${path.sep}`)
			? [toPageFile(pages, target)]
			: []
	})
}

/** The data of the code module of a folder: the code of each of its `modules`, highlighted with `highlight`. */
export async function loadCodes(
	modules: ReadonlyMap<string, ExampleModule>,
	highlight: Highlight,
): Promise<Record<string, ExampleCode>> {
	const codes = await Promise.all(
		[...modules].map(
			async ([name, module]): Promise<[string, ExampleCode]> => [
				name,
				{
					code: module.code,
					highlight: await highlight(trimBlankLines(module.code), DEFAULT_LANG, DEFAULT_THEME),
					...(name === PLAYGROUND && { slots: readPlayground(module).slots }),
				},
			],
		),
	)

	return Object.fromEntries(codes)
}
