import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
	Expression,
	Node,
	ObjectBindingPattern,
	ParameterDeclaration,
	SourceFile,
	TypeNode,
} from 'typescript/unstable/ast'
import {
	isAsExpression,
	isIdentifier,
	isJsxOpeningElement,
	isJsxSelfClosingElement,
	isJsxSpreadAttribute,
	isNonNullExpression,
	isObjectBindingPattern,
	isParenthesizedExpression,
	isSatisfiesExpression,
	isStringLiteral,
	isTypeAliasDeclaration,
	isTypeReferenceNode,
	isVariableDeclaration,
} from 'typescript/unstable/ast'
import { afterAll, describe, expect, it } from 'vitest'
import type { TypeScriptServer } from '../../../scripts/source/ts-server'
import { startTypeScript } from '../../../scripts/source/ts-server'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { isFunctionLike } from '../helpers/ts-ast'
import { docsSites, srcDir, srcRelative, uiRoot } from '../helpers/walk-source'

// Spread-order boundary. CONVENTIONS.md §3.9 decides what a consumer may
// override by where an attribute sits relative to `{...props}`. The rule has
// four parts: the load-bearing attributes, the `data-slot` anchor, the internal
// `ref`, and the composed keys (`style` and the DOM handlers). §3.9 states
// each. This suite holds them, and it does not restate them.
//
// The `ref` part needs to know whether the consumer spread can still carry a
// `ref`. A component that destructures `ref` from its props has taken it out of
// the spread, so the scan reads the parameter patterns of the enclosing
// functions.
//
// The anchor half needs the set of anchors the library selects on. The scan
// computes that set from every `[data-slot=…]` selector in the shipped tree,
// so it cannot drift. It skips `docs`, because the demo tree is a consumer
// root: a demo query must not make an anchor load-bearing.
//
// `type` on the input family stays out of scope. §3.9 names `type` for the
// form-submit hazard, which is a button concern, so `type="password"` on a CVV
// field is a legitimate override.

const SCAN_ROOTS = ['components', 'primitives', 'layouts', 'structure', 'modules', 'plot']

// The spread a consumer's props arrive through: `props`, `rest`, or a rest
// binding of the props under another name (`{ value, ...labelProps }`). An
// internal bag (`{...triggerProps}`) is resolved wiring, not consumer input.
const CONSUMER_SPREAD = /^(?:props|rest)$/

// §4.3 makes `ComponentProps<'tag'>` the only native-prop base, so a props type
// that names it admits native attributes, and one that omits `'ref'` from it
// carries no ref.
const NATIVE_BASE = /\bComponentProps</

const REF_OMITTED = /Omit<\s*ComponentProps<[^>]*>\s*,[^>]*'ref'/

// The element-agnostic base of a component with two elements (§4.3) carries no ref.
const AGNOSTIC_BASE = /\bHTMLAttributes<HTMLElement>/

/**
 * A rest binding of the props of an enclosing function. `native` is true when
 * the props type admits native attributes, so the rest can carry a consumer
 * `role`, `data-slot`, or `ref`. `refTaken` is true when the same pattern binds
 * `ref`, or when the props type omits it.
 */
type RestBinding = { name: string; native: boolean; refTaken: boolean; taken: Set<string> }

/**
 * The expression under its parentheses and casts. A cast changes the type of a
 * spread, not the keys it carries, so `{...(props as T)}` is a consumer spread.
 */
function uncast(node: Expression): Expression {
	return isParenthesizedExpression(node) ||
		isAsExpression(node) ||
		isSatisfiesExpression(node) ||
		isNonNullExpression(node)
		? uncast(node.expression)
		: node
}

// The keys that hold a handler or an object, so a spread position keeps only
// one side (§3.9): `style` and each handler of the React DOM attributes. The set
// comes from the `DOMAttributes` of `@types/react`, so a handler of a library,
// such as the `onAnimationComplete` of Motion, is not in it.
const COMPOSED_KEYS = new Set(['style', ...domHandlers()])

/** The handler names of the `DOMAttributes` interface of `@types/react`. */
function domHandlers(): string[] {
	const types = readFileSync(join(uiRoot, 'node_modules/@types/react/index.d.ts'), 'utf8')

	const start = types.indexOf('interface DOMAttributes<T> {')

	const body = types.slice(start, types.indexOf('\n    }', start))

	return [...body.matchAll(/^\s+(on[A-Z]\w*)\??:/gm)].flatMap((match) => match[1] ?? [])
}

const LOAD_BEARING =
	/^(?:role|tabIndex|aria-(?:checked|selected|expanded|pressed|current|orientation|disabled|invalid|required|multiselectable|activedescendant))$/

// Hosts that put a real `<button>` in the DOM, where a stray `type` submits
// the enclosing form.
const BUTTON_HOST = /^(?:button|Button|IconButton|Element|Polymorphic\w*)$/

/**
 * One JSX attribute beside the consumer spread. `value` is the text of a string
 * literal. `source` is the text of the initializer, so the scan can see an
 * attribute that composes the key of the spread.
 */
type Attribute = { name: string; value?: string; source?: string }

/**
 * One JSX element that takes a consumer spread, and the attributes on each side
 * of it. `refTaken` is true when an enclosing function destructures `ref` from
 * its props, so the spread cannot carry one.
 */
type Site = {
	file: string
	line: number
	tag: string
	before: Attribute[]
	after: Attribute[]
	refTaken: boolean
	/** The name of the consumer spread, such as `props`. */
	spread: string
	/**
	 * The keys that the consumer spread cannot carry: each key that the props
	 * pattern binds, and each key that the props type omits from its native
	 * base. `undefined` when the spread carries no native attributes, so it
	 * carries no `style` and no native handler either.
	 */
	taken: Set<string> | undefined
}

/**
 * The attributes written before the consumer spread, for every JSX element in
 * one file that takes one. An element with no consumer spread is skipped,
 * because §3.9 speaks only about the two sides of that spread.
 *
 * @param file - The path that a site reports.
 * @param parsed - The parse of the file, in the TSX grammar.
 */
function sitesIn(file: string, parsed: SourceFile): Site[] {
	const sites: Site[] = []

	// A JSX name can be an identifier or a namespaced name, so read it from the
	// source. `getStart` skips the leading trivia that `pos` includes: without
	// it, an attribute below a comment reads as the comment plus its own name.
	const text = (node: Node) => parsed.text.slice(node.getStart(), node.end)

	// How many enclosing functions destructure `ref` from their first parameter.
	let refTakers = 0

	// The rest bindings of the props of the enclosing functions, innermost last.
	const rests: RestBinding[] = []

	// The props parameter of each enclosing function, innermost last, so a rest
	// that the body destructures from it reads the type of the parameter.
	const propsParams: (ParameterDeclaration | undefined)[] = []

	const visit = (node: Node): void => {
		const takesRef = isFunctionLike(node) && destructuresRef(node.parameters[0])

		if (takesRef) refTakers += 1

		const scope = isFunctionLike(node)

		if (scope) propsParams.push(node.parameters[0])

		const pushed = rests.length

		if (scope && node.parameters[0]) {
			const parameter = node.parameters[0]

			if (isObjectBindingPattern(parameter.name)) {
				const rest = findRest(parameter.name, parameter.type, parsed)

				if (rest) rests.push(rest)
			}
		}

		// `const { ref, ...rest } = props` in the body reads the type of `props`.
		if (isVariableDeclaration(node) && isObjectBindingPattern(node.name) && node.initializer) {
			const parameter = propsParams.at(-1)

			const source = text(node.initializer)

			// A destructure with its own type reads that type.
			if (node.type) {
				const rest = findRest(node.name, node.type, parsed)

				if (rest) rests.push(rest)
			} else if (parameter && isIdentifier(parameter.name) && parameter.name.text === source) {
				const rest = findRest(node.name, parameter.type, parsed)

				if (rest) rests.push(rest)
			}
		}

		/** The binding of a spread name, innermost first. */
		const findBinding = (name: string) => rests.findLast((rest) => rest.name === name)

		if (isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) {
			const before: Attribute[] = []

			const after: Attribute[] = []

			// The first consumer spread splits the attributes; a later spread does not.
			let split = false

			let spreadRefTaken = false

			let spreadTaken: Set<string> | undefined

			let spreadName = ''

			for (const property of node.attributes.properties) {
				if (!isJsxSpreadAttribute(property)) {
					;(split ? after : before).push({
						name: text(property.name),
						value:
							property.initializer && isStringLiteral(property.initializer)
								? property.initializer.text
								: undefined,
						source: property.initializer ? text(property.initializer) : undefined,
					})

					continue
				}

				if (split) continue

				const name = text(uncast(property.expression))

				const binding = findBinding(name)

				// `props` and `rest` stay consumer spreads under any type, as before.
				if (CONSUMER_SPREAD.test(name) || binding?.native) {
					split = true

					spreadName = name

					spreadRefTaken = refTakers > 0 || Boolean(binding?.refTaken)

					// A whole props parameter takes no key, and carries native keys when its type has a native base.
					const parameter = propsParams.at(-1)

					const shape =
						parameter && isIdentifier(parameter.name) && parameter.name.text === name
							? typeText(parameter.type, parsed)
							: ''

					if (binding?.native) spreadTaken = binding.taken
					else if (NATIVE_BASE.test(shape)) spreadTaken = omittedKeys(shape)
				}
			}

			if (split) {
				sites.push({
					file,
					line: parsed.getLineAndCharacterOfPosition(node.tagName.getStart()).line + 1,
					tag: text(node.tagName),
					before,
					after,
					refTaken: spreadRefTaken,
					spread: spreadName,
					taken: spreadTaken,
				})
			}
		}

		node.forEachChild(visit)

		if (takesRef) refTakers -= 1

		if (scope) propsParams.pop()

		// A function scope drops the rests of its parameter and of its body.
		if (scope) rests.length = pushed
	}

	visit(parsed)

	return sites
}

/**
 * The rest binding of an object pattern over props of `type`, if the pattern
 * has one. A type reference reads the alias of that name in the same file, so
 * `{ ...labelProps }: KanbanProps<T>` reads `type KanbanProps<T> = …`.
 */
function findRest(
	pattern: ObjectBindingPattern,
	type: TypeNode | undefined,
	parsed: SourceFile,
): RestBinding | undefined {
	const rest = pattern.elements.find((element) => element.dotDotDotToken)

	if (rest?.name === undefined || !isIdentifier(rest.name)) return undefined

	const shape = typeText(type, parsed)

	return {
		name: rest.name.text,
		native: NATIVE_BASE.test(shape),
		refTaken: bindsRef(pattern) || REF_OMITTED.test(shape) || AGNOSTIC_BASE.test(shape),
		taken: new Set([...boundKeys(pattern), ...omittedKeys(shape)]),
	}
}

/** The text of a props type, through one alias declared in the same file. */
function typeText(type: TypeNode | undefined, parsed: SourceFile): string {
	if (!type) return ''

	if (isTypeReferenceNode(type) && isIdentifier(type.typeName)) {
		const name = type.typeName.text

		for (const statement of parsed.statements) {
			if (isTypeAliasDeclaration(statement) && statement.name.text === name) {
				return parsed.text.slice(statement.type.getStart(), statement.type.end)
			}
		}
	}

	return parsed.text.slice(type.getStart(), type.end)
}

/** Whether a parameter is an object pattern that binds `ref`, under its own name or an alias. */
function destructuresRef(parameter: ParameterDeclaration | undefined): boolean {
	return (
		parameter !== undefined && isObjectBindingPattern(parameter.name) && bindsRef(parameter.name)
	)
}

/** The keys that a props type omits from its native base, as `Omit<ComponentProps<'li'>, 'onDrag'>` omits `onDrag`. */
function omittedKeys(shape: string): Set<string> {
	const keys = new Set<string>()

	for (const omit of shape.matchAll(/Omit<\s*ComponentProps<[^>]*>\s*,([^>]*)>/g)) {
		for (const key of (omit[1] ?? '').matchAll(/'([^']+)'/g)) {
			if (key[1]) keys.add(key[1])
		}
	}

	return keys
}

/** The keys that an object pattern binds, under their own names or an alias. */
function boundKeys(pattern: ObjectBindingPattern): Set<string> {
	const keys = new Set<string>()

	for (const element of pattern.elements) {
		const key = element.propertyName ?? element.name

		if (!element.dotDotDotToken && key !== undefined && isIdentifier(key)) keys.add(key.text)
	}

	return keys
}

/** Whether an object pattern binds `ref`, under its own name or an alias. */
function bindsRef(pattern: ObjectBindingPattern): boolean {
	return pattern.elements.some((element) => {
		const key = element.propertyName ?? element.name

		return key !== undefined && isIdentifier(key) && key.text === 'ref'
	})
}

/**
 * One walk: the pre-spread sites to judge, and the anchors the library reads.
 * The server parses the files of the sites in one project.
 */
function scan(server: TypeScriptServer): { sites: Site[]; anchors: Set<string> } {
	const anchors = new Set<string>()

	const files: string[] = []

	walkSource(
		srcDir,
		(path, source) => {
			if (!isSourceFile(path)) return

			for (const selector of source.matchAll(/\[data-slot=["']?([a-z0-9-]+)["']?\]/g)) {
				if (selector[1]) anchors.add(selector[1])
			}

			const file = srcRelative(path)

			if (path.endsWith('.tsx') && SCAN_ROOTS.some((root) => file.startsWith(`${root}/`))) {
				files.push(path)
			}
		},
		docsSites,
	)

	const sites = [...server.parse(files)].flatMap(([path, parsed]) =>
		sitesIn(srcRelative(path), parsed),
	)

	return { sites, anchors }
}

/** Every complaint that `flag` makes, as `<file>:<line> <detail>`. */
function collect(
	sites: Site[],
	flag: (site: Site, attribute: Attribute) => string | undefined,
): string[] {
	const found: string[] = []

	for (const site of sites) {
		for (const attribute of site.before) {
			const detail = flag(site, attribute)

			if (detail) found.push(`${site.file}:${site.line} ${detail}`)
		}
	}

	return found
}

/**
 * Each `style` or handler that a site writes while its consumer spread still
 * carries the key. On either side of the spread, one of the two values is lost,
 * as with a ref. After the spread, an attribute that reads the key from the
 * spread, such as `props.onClick`, composes both.
 */
function composedKeys(sites: Site[]): string[] {
	return collect(
		sites.map((site) => ({
			...site,
			before: [
				...site.before,
				...site.after.filter(
					(attribute) => !attribute.source?.includes(`${site.spread}.${attribute.name}`),
				),
			],
		})),
		(site, attribute) =>
			site.taken && COMPOSED_KEYS.has(attribute.name) && !site.taken.has(attribute.name)
				? `<${site.tag}> ${attribute.name}`
				: undefined,
	)
}

const lines = (violations: string[]) => violations.join('\n  ')

describe('spread order boundary', () => {
	// The TypeScript server parses each source that this file reads, and stops
	// after the last case.
	const server = startTypeScript(uiRoot)

	afterAll(() => server.close())

	const { sites, anchors } = scan(server)

	/** The sites of a fixture `source` under the file name `file`. */
	const fixture = (file: string, source: string) => sitesIn(file, server.parseText(file, source))

	const ordered = collect(sites, (site, attribute) =>
		LOAD_BEARING.test(attribute.name) || (attribute.name === 'type' && BUTTON_HOST.test(site.tag))
			? `<${site.tag}> ${attribute.name}`
			: undefined,
	)

	const anchored = collect(sites, (site, attribute) =>
		attribute.name === 'data-slot' && attribute.value && anchors.has(attribute.value)
			? `<${site.tag}> data-slot="${attribute.value}"`
			: undefined,
	)

	// A ref on either side of a spread that still carries a consumer ref loses
	// one of the two: before the spread the consumer ref replaces it, after the
	// spread it replaces the consumer ref.
	const refs = collect(
		sites.map((site) => ({ ...site, before: [...site.before, ...site.after] })),
		(site, attribute) =>
			attribute.name === 'ref' && !site.refTaken ? `<${site.tag}> ref` : undefined,
	)

	const composed = composedKeys(sites)

	it('no element writes a load-bearing attribute before its spread', () => {
		expect(
			ordered,
			`load-bearing attributes a stray consumer prop replaces (move them below the spread, CONVENTIONS.md §3.9):\n  ${lines(ordered)}`,
		).toEqual([])
	})

	it('no element writes a library-read data-slot before its spread', () => {
		expect(
			anchored,
			`anchors the library selects on that a consumer rename takes away (move them below the spread, CONVENTIONS.md §3.9):\n  ${lines(anchored)}`,
		).toEqual([])
	})

	it('no element writes a ref that a consumer ref replaces', () => {
		expect(
			refs,
			`internal refs a consumer ref replaces (destructure \`ref\` and join it through useComposedRefs, CONVENTIONS.md §3.9):\n  ${lines(refs)}`,
		).toEqual([])
	})

	it('no element writes a style or a handler that a consumer key replaces', () => {
		expect(
			composed,
			`styles and handlers that the spread still carries (destructure the key and merge it: composeEventHandlers for a handler, a spread of props.style for a style, CONVENTIONS.md §3.9):\n  ${lines(composed)}`,
		).toEqual([])
	})

	it('finds a style or a handler that the spread still carries', () => {
		const found = (source: string) => composedKeys(fixture('keys.tsx', source))

		const base = `type P = ComponentProps<'div'>`

		expect(
			found(`${base}\nfunction A(props: P) { return <div onClick={go} {...props} /> }`),
		).toEqual(['keys.tsx:2 <div> onClick'])

		expect(
			found(`${base}\nfunction A({ ...props }: P) { return <div {...props} style={s} /> }`),
		).toEqual(['keys.tsx:2 <div> style'])

		// Composed from the spread, taken out of it, or omitted from its type.
		expect(
			found(
				`${base}\nfunction A(props: P) { return <div {...props} onClick={compose(props.onClick, go)} /> }`,
			),
		).toEqual([])

		expect(
			found(
				`${base}\nfunction A({ onClick, ...props }: P) { return <div {...props} onClick={go} /> }`,
			),
		).toEqual([])

		expect(
			found(
				`type Q = Omit<ComponentProps<'li'>, 'onDragEnd'>\nfunction A({ ...props }: Q) { return <li {...props} onDragEnd={go} /> }`,
			),
		).toEqual([])

		// A handler of a library, not of the DOM, is out of reach of the spread.
		expect(
			found(
				`${base}\nfunction A({ ...props }: P) { return <m.div {...props} onAnimationComplete={go} /> }`,
			),
		).toEqual([])
	})

	it('reads a ref taken out of the props, under an alias too', () => {
		const [taken] = fixture(
			'taken.tsx',
			`function A({ ref: outer, ...props }) { return <div ref={inner} {...props} /> }`,
		)

		const [open] = fixture(
			'open.tsx',
			`function B(props) { return <div ref={inner} {...props} /> }`,
		)

		expect(taken?.refTaken).toBe(true)

		expect(open?.refTaken).toBe(false)
	})

	it('reads a consumer spread behind a cast', () => {
		const [site] = fixture('cast.tsx', `export const a = <div role="row" {...(props as object)} />`)

		expect(site?.before).toEqual([{ name: 'role', value: 'row', source: '"row"' }])
	})

	it('reads a rest of native props under another name, and the ref after it', () => {
		const [site] = fixture(
			'rest.tsx',
			`type BoardProps = Omit<ComponentProps<'section'>, 'className'> & { size?: string }
			function Board({ size, ...labelProps }: BoardProps) { return <section {...labelProps} ref={inner} /> }`,
		)

		expect(site?.after).toEqual([{ name: 'ref', value: undefined, source: '{inner}' }])

		expect(site?.refTaken).toBe(false)
	})

	it('reads no consumer spread in a rest of props with no native base', () => {
		const sites = fixture(
			'label.tsx',
			`type GaugeProps = AccessibleName & { value: number }
			function Gauge({ value, ...labelProps }: GaugeProps) { return <div role="meter" {...labelProps} /> }`,
		)

		expect(sites).toEqual([])
	})

	it('reads a ref taken out of the props in the body, or omitted from the props type', () => {
		const [body] = fixture(
			'body.tsx',
			`type AProps = ComponentProps<'div'>
			function A(props: AProps) { const { ref: outer, ...rest } = props; return <div {...rest} ref={inner} /> }`,
		)

		const [omitted] = fixture(
			'omitted.tsx',
			`type BProps = Omit<ComponentProps<'button'>, 'ref' | 'type'>
			function B({ ...props }: BProps) { return <button {...props} ref={inner} /> }`,
		)

		expect(body?.refTaken).toBe(true)

		expect(omitted?.refTaken).toBe(true)
	})
})
