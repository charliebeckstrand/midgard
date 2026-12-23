import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import type { ESTree } from 'vite'
import { normalizePath } from 'vite'
import type { ShikiHighlight } from '../../components/code/code-shiki-highlighter.ts'
import { DEFAULT_LANG, DEFAULT_THEME, trimBlankLines } from '../../components/code/code-snippet.ts'
import { humanize } from '../kit/humanize.ts'
import { PLAYGROUND } from '../kit/names.ts'
import type { PlaygroundSource, Slots } from './playground-source.ts'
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

/** The component of a playground, and the values in its source (`playground-source.ts`). */
export type PlaygroundMeta = Pick<PlaygroundSource, 'component' | 'values'>

/** What the plugin adds to the default export of an example module. */
export type ExampleMeta = {
	/** The title of the example, from the file name: `with-icon.tsx` gives `With icon`. Each playground has the title `Playground`. */
	title: string
	/** The id of the heading of the example, from {@link toCodeKey}: `with-icon.tsx` gives `with-icon`. */
	id: string
	/**
	 * The files whose calls the Actions of the example show, from
	 * {@link toPageFile}: the example, then each module of `pages` that it
	 * imports, such as a part that a sibling module gives.
	 */
	files: readonly string[]
	/** For a playground, what its fields read from its source. */
	playground?: PlaygroundMeta
	/** Loads the code of the example, from the code module of its folder. */
	code: () => Promise<ExampleCode>
}

/** Parses TSX, as the `parse` of a plugin context does. */
export type Parser = (code: string, options: { lang: 'ts' | 'tsx' }) => ESTree.Program

/**
 * The public id of the code module of a folder in `pages`. The module holds
 * the code of each example in the folder, so a page or a tab loads one code
 * module for all of its examples.
 */
export const CODE = 'virtual:docs/code/'

/** The public id of the code module of the folder of the example at `file` in `pages`. */
export function toCodeId(pages: string, file: string): string {
	return CODE + normalizePath(path.relative(pages, path.dirname(file)))
}

/** The path of `file` in `pages`, such as `components/tabs/basic.tsx`, which names the Actions of the example. */
export function toPageFile(pages: string, file: string): string {
	return normalizePath(path.relative(pages, file))
}

/**
 * The key of the example at `file` in the code module of its folder, and the
 * id of its heading: the name of the file.
 */
export function toCodeKey(file: string): string {
	return path.basename(file, '.tsx')
}

/** An example module in `pages/`: a TSX file that is not the index of a page or a tab. */
export const EXAMPLE = /(?<!\/index)\.tsx$/

/** An example module: the name of its default export and, for a playground, its {@link PlaygroundSource}. */
type Example = { name: string; playground?: PlaygroundSource }

/**
 * Reads an example module. A module with no default export is not an example,
 * such as the data that examples share. It throws when the default export is
 * not a named function.
 */
export function readExample(
	program: ESTree.Program,
	code: string,
	file: string,
): Example | undefined {
	const exported = program.body.find((node) => node.type === 'ExportDefaultDeclaration')

	if (!exported) return undefined

	const { declaration } = exported

	if (declaration.type !== 'FunctionDeclaration' || !declaration.id) {
		throw new Error(`${file}: an example exports a named function as its default export`)
	}

	return {
		name: declaration.id.name,
		...(toCodeKey(file) === PLAYGROUND && {
			playground: readPlayground(program, code, file, declaration),
		}),
	}
}

/**
 * The code that adds the {@link ExampleMeta} of `example`, the example at
 * `file`, to its default export. `program` is the parse of the module. The
 * code goes at the end of the module and moves no other code, so the transform
 * keeps the source map as it is.
 */
export function attachMeta(
	{ name, playground }: Example,
	program: ESTree.Program,
	file: string,
	pages: string,
): string {
	const meta = [
		`title: ${JSON.stringify(humanize(toCodeKey(file)))}`,
		`id: ${JSON.stringify(toCodeKey(file))}`,
		`files: ${JSON.stringify([toPageFile(pages, file), ...readPageImports(program, file, pages)])}`,
		`code: () => import(${JSON.stringify(toCodeId(pages, file))}).then((module) => module.default[${JSON.stringify(toCodeKey(file))}])`,
	]

	if (playground) {
		const { component, values } = playground

		meta.push(`playground: ${JSON.stringify({ component, values } satisfies PlaygroundMeta)}`)
	}

	return `\nObject.assign(${name}, { ${meta.join(', ')} })\n`
}

/**
 * The modules of `pages` that the module at `file` imports, from
 * {@link toPageFile}. The docs plugin labels the JSX of each, so its calls go
 * to the Actions of the file that holds the JSX.
 */
function readPageImports(program: ESTree.Program, file: string, pages: string): string[] {
	return program.body.flatMap((statement) => {
		if (statement.type !== 'ImportDeclaration' || !statement.source.value.startsWith('.')) return []

		const target = path.resolve(path.dirname(file), statement.source.value)

		return target.endsWith('.tsx') && target.startsWith(`${pages}${path.sep}`)
			? [toPageFile(pages, target)]
			: []
	})
}

/** Reads the code of the example at `file`. It gives nothing for a module that is not an example. */
async function readCode(
	parse: Parser,
	highlight: Highlight,
	file: string,
): Promise<ExampleCode | undefined> {
	const code = await readFile(file, 'utf8')

	const example = readExample(parse(code, { lang: 'tsx' }), code, file)

	if (!example) return undefined

	return {
		code,
		highlight: await highlight(trimBlankLines(code), DEFAULT_LANG, DEFAULT_THEME),
		...(example.playground && { slots: example.playground.slots }),
	}
}

/** The {@link EXAMPLE} modules of `folder`. */
export async function exampleFiles(folder: string): Promise<string[]> {
	const entries = await readdir(folder, { withFileTypes: true })

	return entries
		.filter((entry) => entry.isFile())
		.map((entry) => path.join(folder, entry.name))
		.filter((file) => EXAMPLE.test(file))
		.toSorted()
}

/**
 * Loads the code module of a folder: the code of each example in `files`, by
 * {@link toCodeKey}, highlighted with `highlight`.
 */
export async function loadCodes(
	parse: Parser,
	highlight: Highlight,
	files: readonly string[],
): Promise<Record<string, ExampleCode>> {
	const codes = await Promise.all(
		files.map(async (file) => [file, await readCode(parse, highlight, file)] as const),
	)

	return Object.fromEntries(
		codes.flatMap(([file, code]) => (code ? [[toCodeKey(file), code]] : [])),
	)
}
