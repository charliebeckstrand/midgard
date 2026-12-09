import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import type { ESTree } from 'vite'
import { Visitor, normalizePath } from 'vite'
import type { ShikiHighlight } from '../../components/code/code-shiki-highlighter.ts'
import { DEFAULT_LANG, DEFAULT_THEME, trimBlankLines } from '../../components/code/code-snippet.ts'
import { humanize } from '../kit/humanize.ts'
import { PLAYGROUND } from '../kit/names.ts'

/** The code of an example: the source of its file, and the markup that `CodeBlock` paints. */
export type ExampleCode = {
	code: string
	/**
	 * The highlight of `code` for `primeCodeBlock`, with the language and the
	 * theme of `CodeBlock`: the markup, and the background and the type of the theme.
	 */
	highlight: ShikiHighlight
	/**
	 * For a playground, where the props go as attributes: the index in `code`,
	 * and the white space that went before the spread in the source.
	 */
	spread?: Slot
	/**
	 * For a playground, where each prop of a part goes as an attribute, by the
	 * name of the prop ({@link ExampleMeta.parts}).
	 */
	parts?: { readonly [prop: string]: Slot }
}

/**
 * A place in the code of a playground for attributes: the index in the code,
 * and the white space before each attribute. `order` is the start of the
 * place in the source, so two places at one index keep the order of the source.
 */
export type Slot = { index: number; separator: string; order: number }

/** Highlights `code` with Shiki, as `highlightShiki` does. */
export type Highlight = (code: string, lang: string, theme: string) => Promise<ShikiHighlight>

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
	/** For a playground, the name of the component that takes the props. */
	component?: string
	/**
	 * For a playground, the component of each prop that goes to a part, by the
	 * name of the prop. The playground takes the prop out of its props
	 * parameter and gives it to the part, such as `animate` to `TabContents`.
	 */
	parts?: { readonly [prop: string]: string }
	/** Loads the code of the example, from the code module of its folder. */
	code: () => Promise<ExampleCode>
}

/** The source of a module in the language of a copy (`copies.ts`). */
export type Translate = (code: string, file: string) => string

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

function isPlayground(file: string): boolean {
	return toCodeKey(file) === PLAYGROUND
}

/** A range of the source, from `start` to `end`. */
type Range = { start: number; end: number }

/**
 * An attribute that "Show code" replaces: its range, from the start of the
 * white space before it, the white space, and the name of its element.
 */
type Place = Range & { separator: string; component: string }

type Example = {
	/** The name of the default export. */
	name: string
	/**
	 * The `{...props}` spread of a playground. `start` is the start of the white
	 * space before it. `cuts` is the code that "Show code" leaves out, from
	 * {@link findCuts}. `parts` holds the attribute of each prop that the
	 * playground takes out of its props and gives to a part, by its name.
	 */
	spread?: Place & { cuts: readonly Range[]; parts: { readonly [prop: string]: Place } }
}

/** An identifier in the source: its name and its start, and `jsx` for the name of an element or an attribute. */
type Name = { name: string; start: number; jsx?: true }

/** A declaration at the top of a module that a cut can remove. */
type Declaration = {
	name: string
	node: Range
	statement:
		| ESTree.ImportDeclaration
		| ESTree.TSTypeAliasDeclaration
		| ESTree.TSInterfaceDeclaration
}

function isWithin(start: number, ranges: readonly Range[]): boolean {
	return ranges.some((range) => start >= range.start && start < range.end)
}

/** The total length of each of `cuts` that ends at `index` or before it. */
function cutLength(cuts: readonly Range[], index: number): number {
	return cuts.reduce((total, cut) => (cut.end <= index ? total + cut.end - cut.start : total), 0)
}

/** `source` with no `cuts`. The cuts do not overlap. */
function removeCuts(source: string, cuts: readonly Range[]): string {
	return cuts
		.toSorted((a, b) => b.start - a.start)
		.reduce((code, cut) => code.slice(0, cut.start) + code.slice(cut.end), source)
}

/**
 * The range of a statement with its line break. When a blank line is before
 * and after the statement, the range includes the blank line after it, so
 * one blank line stays.
 */
function toLineCut(code: string, { start, end }: Range): Range {
	const next = code[end] === '\n' ? end + 1 : end

	const isBlankBefore = start === 0 || code.slice(start - 2, start) === '\n\n'

	return { start, end: isBlankBefore && code[next] === '\n' ? next + 1 : next }
}

/**
 * The declarations at the top of `program` that a cut can remove: each named
 * import, each type alias, and each interface.
 */
function readDeclarations(program: ESTree.Program): Declaration[] {
	return program.body.flatMap((statement): Declaration[] => {
		if (statement.type === 'ImportDeclaration') {
			return statement.specifiers.flatMap((specifier) =>
				specifier.type === 'ImportSpecifier'
					? [{ name: specifier.local.name, node: specifier, statement }]
					: [],
			)
		}

		if (
			statement.type === 'TSTypeAliasDeclaration' ||
			statement.type === 'TSInterfaceDeclaration'
		) {
			return [{ name: statement.id.name, node: statement, statement }]
		}

		return []
	})
}

/**
 * The ranges that remove the `removed` declarations. A statement whose named
 * imports all go and that has no other import goes with its line. A named
 * import goes with the comma before it, or with the comma after it when each
 * named import before it goes too.
 */
function toDeclarationCuts(code: string, removed: ReadonlySet<Declaration>): Range[] {
	const statements = new Set([...removed].map(({ statement }) => statement))

	return [...statements].flatMap((statement): Range[] => {
		if (statement.type !== 'ImportDeclaration') return [toLineCut(code, statement)]

		const specifiers = statement.specifiers

		const nodes = new Set([...removed].map(({ node }) => node))

		const isRemoved = (node: Range) => nodes.has(node)

		const kept = specifiers.filter((specifier) => !isRemoved(specifier))

		const last = kept.at(-1)

		if (!last) return [toLineCut(code, statement)]

		// Only a default import stays, so the braces go with the named imports.
		if (last.type !== 'ImportSpecifier') {
			return [{ start: last.end, end: code.indexOf('}', last.end) + 1 }]
		}

		return specifiers.flatMap((specifier, index): Range[] => {
			if (!isRemoved(specifier)) return []

			const before = specifiers.slice(0, index)

			const previous = before.at(-1)

			const next = specifiers[index + 1]

			if (previous && before.some((node) => !isRemoved(node))) {
				return [{ start: previous.end, end: specifier.end }]
			}

			return [{ start: specifier.start, end: next ? next.start : specifier.end }]
		})
	})
}

/** A name that the props parameter binds, and the place of the code that reads it for the props. */
type Binding = { name: string; place: Range }

/**
 * Each identifier of `names` that can read a binding: not a JSX name, and not
 * the name of a property, as in `section.value`, `{ value: 1 }`, or the type
 * `{ value?: string }`. `keys` holds the start of each name of a property.
 */
function toReads(names: readonly Name[], keys: ReadonlySet<number>): Name[] {
	return names.filter(({ start, jsx }) => !jsx && !keys.has(start))
}

/**
 * The code that "Show code" leaves out of a playground, because the
 * attributes take the place of the spread and of the attribute of each part:
 * the `places`, and the code that only they use. When no other code reads a
 * name that the props parameter binds, the parameter goes with its type. Then
 * each named import, type alias, and interface goes when only the code that
 * goes names it, such as the type import of the props. `names` is each
 * identifier of `program`, and `reads` is each of them that can read a binding
 * ({@link toReads}).
 */
function findCuts(
	program: ESTree.Program,
	code: string,
	param: Range,
	bindings: readonly Binding[],
	names: readonly Name[],
	reads: readonly Name[],
): Range[] {
	const places = bindings.map(({ place }) => place)

	const isRead = reads.some(({ name, start }) =>
		bindings.some((binding) => binding.name === name && !isWithin(start, [param, binding.place])),
	)

	if (isRead) return places

	const declarations = readDeclarations(program)

	const removed = new Set<Declaration>()

	const isUnused = (declaration: Declaration) => {
		if (removed.has(declaration)) return false

		const cut = [...places, param, ...[...removed].map(({ node }) => node)]

		const uses = names.filter(
			({ name, start }) => name === declaration.name && !isWithin(start, [declaration.node]),
		)

		return uses.length > 0 && uses.every(({ start }) => isWithin(start, cut))
	}

	// A type alias that goes can be the only user of another declaration.
	for (let next = declarations.find(isUnused); next; next = declarations.find(isUnused)) {
		removed.add(next)
	}

	return [...places, { start: param.start, end: param.end }, ...toDeclarationCuts(code, removed)]
}

/**
 * The names that the props parameter of a playground binds: the props, which
 * the playground spreads, and each prop that it takes out for a part. The
 * parameter is an identifier, such as `props`, or a pattern of shorthand
 * names with a rest, such as `{ animate, ...props }`.
 */
function readParam(
	param: ESTree.ParamPattern | undefined,
): { spread: string; parts: string[] } | undefined {
	if (param?.type === 'Identifier') return { spread: param.name, parts: [] }

	if (param?.type !== 'ObjectPattern') return undefined

	const rest = param.properties.at(-1)

	if (rest?.type !== 'RestElement' || rest.argument.type !== 'Identifier') return undefined

	const parts: string[] = []

	for (const property of param.properties.slice(0, -1)) {
		if (
			property.type !== 'Property' ||
			!property.shorthand ||
			property.key.type !== 'Identifier' ||
			property.value.type !== 'Identifier'
		) {
			return undefined
		}

		parts.push(property.key.name)
	}

	return { spread: rest.argument.name, parts }
}

/** The place of `attribute`: its range from the start of the white space before it, and the name of `element`. */
function toPlace(
	code: string,
	element: ESTree.JSXOpeningElement,
	attribute: ESTree.JSXAttributeItem,
): Place {
	const start = code.slice(0, attribute.start).trimEnd().length

	return {
		start,
		end: attribute.end,
		separator: code.slice(start, attribute.start),
		component: code.slice(element.name.start, element.name.end),
	}
}

/**
 * Reads an example module: the name of its default export and, for a
 * playground, the one `{...props}` spread of its props. A playground can take
 * a prop out of its props and give it to a part, such as
 * `{ animate, ...props }` and `<TabContents animate={animate}>`, and gives each
 * such prop exactly once. A module with no default export is not an example,
 * such as the data that examples share. It throws when the default export is
 * not a named function, and when a playground does not spread its props
 * exactly once, or does not give a prop of a part exactly once.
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

	const name = declaration.id.name

	if (!isPlayground(file)) return { name }

	const [param] = declaration.params

	const bound = readParam(param)

	if (!param || !bound) {
		throw new Error(
			`${file}: a playground takes its props as one parameter: props, or a pattern of names with a rest, such as { animate, ...props }`,
		)
	}

	const spreads: Place[] = []

	const parts = new Map(bound.parts.map((part) => [part, [] as Place[]]))

	const names: Name[] = []

	const keys = new Set<number>()

	new Visitor({
		Identifier({ name, start }) {
			names.push({ name, start })
		},
		JSXIdentifier({ name, start }) {
			names.push({ name, start, jsx: true })
		},
		MemberExpression(member) {
			if (!member.computed) keys.add(member.property.start)
		},
		Property(property) {
			if (!property.computed && !property.shorthand) keys.add(property.key.start)
		},
		TSPropertySignature(signature) {
			if (!signature.computed) keys.add(signature.key.start)
		},
		JSXOpeningElement(element) {
			for (const attribute of element.attributes) {
				if (
					attribute.type === 'JSXSpreadAttribute' &&
					attribute.argument.type === 'Identifier' &&
					attribute.argument.name === bound.spread
				) {
					spreads.push(toPlace(code, element, attribute))
				}

				if (
					attribute.type === 'JSXAttribute' &&
					attribute.name.type === 'JSXIdentifier' &&
					attribute.value?.type === 'JSXExpressionContainer' &&
					attribute.value.expression.type === 'Identifier' &&
					attribute.value.expression.name === attribute.name.name
				) {
					parts.get(attribute.name.name)?.push(toPlace(code, element, attribute))
				}
			}
		},
	}).visit(program)

	const [spread] = spreads

	if (spreads.length !== 1 || !spread) {
		throw new Error(
			`${file}: a playground spreads its props parameter onto one element exactly once ({...props}), and this one spreads it ${spreads.length} times`,
		)
	}

	const places: [string, Place][] = []

	for (const [part, found] of parts) {
		const [place] = found

		if (found.length !== 1 || !place) {
			throw new Error(
				`${file}: a playground gives the prop ${part} that it takes out of its props to one part exactly once (${part}={${part}}), and this one gives it ${found.length} times`,
			)
		}

		places.push([part, place])
	}

	const bindings = [
		{ name: bound.spread, place: spread },
		...places.map(([part, place]) => ({ name: part, place })),
	]

	return {
		name,
		spread: {
			...spread,
			cuts: findCuts(program, code, param, bindings, names, toReads(names, keys)),
			parts: Object.fromEntries(places),
		},
	}
}

/**
 * The code that adds the {@link ExampleMeta} of an example module to its
 * default export. `program` is the parse of `code`. The code goes at the end
 * of the module and moves no other code, so the transform keeps the source
 * map as it is. It gives no code for a module that is not an example. The
 * `query` of a copy in a language, such as `?lang=es`, goes on the id of the
 * code module, so "Show code" shows the copy.
 */
export function attachMeta(
	program: ESTree.Program,
	code: string,
	file: string,
	pages: string,
	query = '',
): string | undefined {
	const example = readExample(program, code, file)

	if (!example) return undefined

	const { name, spread } = example

	const meta = [
		`title: ${JSON.stringify(humanize(toCodeKey(file)))}`,
		`id: ${JSON.stringify(toCodeKey(file))}`,
		`files: ${JSON.stringify([toPageFile(pages, file), ...readPageImports(program, file, pages)])}`,
		...(spread ? [`component: ${JSON.stringify(spread.component)}`] : []),
		...(spread && Object.keys(spread.parts).length > 0
			? [
					`parts: ${JSON.stringify(Object.fromEntries(Object.entries(spread.parts).map(([part, { component }]) => [part, component])))}`,
				]
			: []),
		`code: () => import(${JSON.stringify(toCodeId(pages, file) + query)}).then((module) => module.default[${JSON.stringify(toCodeKey(file))}])`,
	]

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

/**
 * Reads the code of the example at `file`. The source of a playground has no
 * `{...props}` spread, no attribute that gives a part a prop, and no code that
 * only they use ({@link findCuts}). `spread` gives the place of the spread,
 * and `parts` the place of each attribute of a part. The markup is the
 * highlight of the code with no props, so a playground at its defaults shows
 * its code highlighted at once too. It gives nothing for a module that is not
 * an example.
 */
async function readCode(
	parse: Parser,
	highlight: Highlight,
	file: string,
	translate: Translate,
): Promise<ExampleCode | undefined> {
	const source = translate(await readFile(file, 'utf8'), file)

	const example = readExample(parse(source, { lang: 'tsx' }), source, file)

	if (!example) return undefined

	const { spread } = example

	if (!spread) {
		return {
			code: source,
			highlight: await highlight(trimBlankLines(source), DEFAULT_LANG, DEFAULT_THEME),
		}
	}

	const code = removeCuts(source, spread.cuts)

	const toSlot = ({ start, separator }: Place): Slot => ({
		index: start - cutLength(spread.cuts, start),
		separator,
		order: start,
	})

	const parts = Object.entries(spread.parts)

	return {
		code,
		highlight: await highlight(trimBlankLines(code), DEFAULT_LANG, DEFAULT_THEME),
		spread: toSlot(spread),
		...(parts.length > 0 && {
			parts: Object.fromEntries(parts.map(([part, place]) => [part, toSlot(place)])),
		}),
	}
}

/**
 * The files in `files` that are examples. A module with no default export,
 * such as the data that examples share, is not one.
 */
export async function examplesIn(parse: Parser, files: readonly string[]): Promise<string[]> {
	const examples = await Promise.all(
		files.map(async (file) => {
			const source = await readFile(file, 'utf8')

			return [file, readExample(parse(source, { lang: 'tsx' }), source, file)] as const
		}),
	)

	return examples.flatMap(([file, example]) => (example ? [file] : []))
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
 * {@link toCodeKey}, highlighted with `highlight`. `translate` gives the source
 * of the copy in a language.
 */
export async function loadCodes(
	parse: Parser,
	highlight: Highlight,
	files: readonly string[],
	translate: Translate = (code) => code,
): Promise<Record<string, ExampleCode>> {
	const codes = await Promise.all(
		files.map(async (file) => [file, await readCode(parse, highlight, file, translate)] as const),
	)

	return Object.fromEntries(
		codes.flatMap(([file, code]) => (code ? [[toCodeKey(file), code]] : [])),
	)
}
