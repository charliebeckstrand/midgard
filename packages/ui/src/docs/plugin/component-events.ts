import path from 'node:path'
import type { ESTree } from 'vite'
import { Visitor } from 'vite'

/** A prop that holds a callback: `on`, then a capital letter. */
const CALLBACK = /^on[A-Z]/

/** The props that React keeps, and that never get to the component. */
const RESERVED = new Set(['key', 'ref'])

/** The values that hold no function: a literal, a template, and an element. */
const INERT = new Set(['Literal', 'TemplateLiteral', 'JSXElement', 'JSXFragment'])

/** The values that are functions. */
const FUNCTION = new Set(['ArrowFunctionExpression', 'FunctionExpression'])

/** Text to insert at an index of the code. */
export type Insert = { at: number; text: string }

/** The local name of the function of `bindComponentEvents` in a page module. */
const WRAP = '__componentEvent'

/** The local name of `bindComponentEvents` in a page module. */
const BIND = '__bindComponentEvents'

/** The module of `bindComponentEvents`, which the Actions read. */
const EVENTS = JSON.stringify(
	path.resolve(import.meta.dirname, '..', 'debug', 'component-events.ts'),
)

/**
 * The code of a module of `pages/` with each value that its JSX gives to a
 * component sent through `bindComponentEvents` (`debug/component-events.ts`),
 * which records each call of an `on…` callback in the value ({@link labelProps}).
 * `program` is the parse of `code`, and `file` is the path of the page in
 * `pages/`, which names the Actions of its example. It gives nothing for code
 * with no value to wrap and no `extra`, which is more text to insert, such as
 * the spreads of a playground (`playground-source.ts`).
 *
 * The name of the component comes from the tag in the source, so a line names
 * the component in the minified build too.
 */
export function labelPage(
	program: ESTree.Program,
	code: string,
	file: string,
	extra: readonly Insert[] = [],
): string | undefined {
	const labeled = labelProps(program, code, extra)

	// The import and the binding go on the first line, so the lines keep their numbers.
	return labeled === undefined
		? undefined
		: `import { bindComponentEvents as ${BIND} } from ${EVENTS};const ${WRAP} = ${BIND}(${JSON.stringify(file)});${labeled}`
}

/**
 * The code with each value that a component element gets wrapped in a call of
 * the function of `bindComponentEvents`, with the tag and the prop: `<Tabs onValueChange={f}>`
 * gives `<Tabs onValueChange={__componentEvent("Tabs", "onValueChange", f)}>`.
 * A spread gets an empty prop: `<JsonTree {...tree}>` gives
 * `<JsonTree {...__componentEvent("JsonTree", "", tree)}>`. The
 * call finds each callback in the value at run time, such as the
 * `onValueChange` of `sort={{ value, onValueChange }}`, or of a list of menu
 * items. A host element, such as `<div>`, stays as it is, because it has no
 * `on…` prop of a component. These values also stay as they
 * are, because they cannot hold a callback: `key` and `ref`, a literal, a
 * template, an element, and a function under a prop that is not `on…`, such
 * as a render prop. It gives nothing for code with no value to wrap and with
 * no `extra`.
 */
export function labelProps(
	program: ESTree.Program,
	code: string,
	extra: readonly Insert[] = [],
): string | undefined {
	// Each edit inserts text and removes none, so the edits go from the end of
	// the code to the start, and an edit inside the value of another prop keeps its place.
	const inserts: Insert[] = [...extra]

	new Visitor({
		JSXOpeningElement({ name, attributes }) {
			const isComponent =
				name.type === 'JSXMemberExpression' ||
				(name.type === 'JSXIdentifier' && /^[A-Z]/.test(name.name))

			if (!isComponent) return

			const tag = JSON.stringify(code.slice(name.start, name.end))

			for (const attribute of attributes) {
				const target = wrapTarget(attribute)

				if (!target) continue

				inserts.push(
					{
						at: target.node.start,
						text: `${WRAP}(${tag}, ${JSON.stringify(target.prop)}, `,
					},
					{ at: target.node.end, text: ')' },
				)
			}
		},
	}).visit(program)

	if (inserts.length === 0) return undefined

	let labeled = code

	for (const { at, text } of inserts.toSorted((a, b) => b.at - a.at)) {
		labeled = labeled.slice(0, at) + text + labeled.slice(at)
	}

	return labeled
}

/**
 * The prop of an attribute and the value to wrap, or nothing for a value that
 * cannot hold a callback. A spread gives an empty prop and its object.
 */
function wrapTarget(
	attribute: ESTree.JSXAttributeItem,
): { prop: string; node: ESTree.Expression } | undefined {
	if (attribute.type === 'JSXSpreadAttribute') return { prop: '', node: attribute.argument }

	if (
		attribute.name.type !== 'JSXIdentifier' ||
		RESERVED.has(attribute.name.name) ||
		attribute.value?.type !== 'JSXExpressionContainer'
	)
		return undefined

	const { expression } = attribute.value

	const prop = attribute.name.name

	if (
		expression.type === 'JSXEmptyExpression' ||
		INERT.has(expression.type) ||
		(FUNCTION.has(expression.type) && !CALLBACK.test(prop))
	)
		return undefined

	return { prop, node: expression }
}
