// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ESTree } from 'vite'
import { Visitor, parseAst } from 'vite'
import { describe, expect } from 'vitest'
import { it } from '../../docs/__tests__/helpers/extractor.ts'
import type { ComponentApi } from '../../docs/plugin/api.ts'
import { readPlaygrounds } from '../../docs/plugin/fields.ts'
import { findRouteFiles } from '../../docs/plugin/pages.ts'
import { readExamples } from '../helpers/page-examples.ts'
import { srcDir, srcRelative } from '../helpers/walk-source.ts'

// A page shows each state that its component takes (CONVENTIONS.md §13.14).
// The API data of the component of each playground gives the states. A
// `disabled` prop gives Disabled, and a `readOnly` prop gives Read-only. A
// controlled pair, such as `value` with `defaultValue`, gives Controlled. The
// page or the tab of the playground must show each state that its component
// takes, in a written example or in an `ExampleState`.
//
// The API data lists only the props that `ui` declares. A component also takes
// the attributes of its elements (`elements`), so an element gives the states
// of its attributes too, such as `disabled` and `readOnly` of an `input`.

const docs = join(srcDir, 'docs')

const parse = (code: string) => parseAst(code, { lang: 'tsx' })

/** The attributes of each HTML element that give a state. */
const ELEMENT_PROPS: { readonly [tag: string]: readonly string[] } = {
	button: ['disabled'],
	fieldset: ['disabled'],
	input: ['disabled', 'readOnly', 'value', 'defaultValue', 'checked', 'defaultChecked'],
	select: ['disabled', 'value', 'defaultValue'],
	textarea: ['disabled', 'readOnly', 'value', 'defaultValue'],
}

/** Each state, by the file name of its example, and the props that give it. */
const STATES: readonly { name: string; takes: (props: ReadonlySet<string>) => boolean }[] = [
	{
		name: 'controlled',
		takes: (props) =>
			['value', 'checked', 'open'].some(
				(prop) =>
					props.has(prop) && props.has(`default${prop.charAt(0).toUpperCase()}${prop.slice(1)}`),
			),
	},
	{ name: 'disabled', takes: (props) => props.has('disabled') },
	{ name: 'read-only', takes: (props) => props.has('readOnly') },
]

/** The props that `component` takes: the props that `ui` declares, and the attributes of its elements that give a state. */
function readProps(component: ComponentApi): ReadonlySet<string> {
	return new Set([
		...component.props.flatMap(({ name, deprecated }) => (deprecated === undefined ? [name] : [])),
		...(component.elements ?? []).flatMap((tag) => ELEMENT_PROPS[tag] ?? []),
	])
}

/** The states that `ExampleState` shows with the start value of the playground. */
const VALUE_STATES = new Set(['disabled', 'read-only'])

/** Whether the playground module `code` gives the element of its `{...props}` a `defaultValue`. */
function setsDefaultValue(code: string): boolean {
	let found = false

	new Visitor({
		JSXOpeningElement({ attributes }: ESTree.JSXOpeningElement) {
			const spreads = attributes.some((attribute) => attribute.type === 'JSXSpreadAttribute')

			const sets = attributes.some(
				(attribute) =>
					attribute.type === 'JSXAttribute' &&
					attribute.name.type === 'JSXIdentifier' &&
					attribute.name.name === 'defaultValue',
			)

			if (spreads && sets) found = true
		},
	}).visit(parse(code))

	return found
}

describe('state presence', () => {
	it('shows each state that the component of a playground takes', { timeout: 300_000 }, async ({
		extractor,
	}) => {
		const missing: string[] = []

		for (const file of findRouteFiles(docs)) {
			const shown = new Set(readExamples(await readFile(file, 'utf8')).map(({ name }) => name))

			for (const { barrel, component } of await readPlaygrounds(parse, file)) {
				const api = (await extractor.extract(barrel))[component]

				if (!api) throw new Error(`docs: ${barrel} exports no component ${component}`)

				const props = readProps(api)

				for (const { name, takes } of STATES) {
					if (takes(props) && !shown.has(name)) missing.push(`${srcRelative(file)}: ${name}`)
				}
			}
		}

		expect(missing).toEqual([])
	})

	// The playground of a field starts at a value, so that its Disabled and
	// Read-only frames show one (CONVENTIONS.md §13.14). Only a `value` pair that
	// `ui` declares counts: the `value` of an `input` of a Checkbox is its form
	// value, not its state. A playground with no start value, such as one with a
	// `multiple` field, writes its states as example files, so the test does not
	// read it.
	it('starts the playground of a field at a value when the page shows its states', {
		timeout: 300_000,
	}, async ({ extractor }) => {
		const empty: string[] = []

		for (const file of findRouteFiles(docs)) {
			const showsState = readExamples(await readFile(file, 'utf8')).some(
				({ frame, name }) => frame === 'ExampleState' && VALUE_STATES.has(name),
			)

			if (!showsState) continue

			for (const playground of await readPlaygrounds(parse, file)) {
				const { props = [] } =
					(await extractor.extract(playground.barrel))[playground.component] ?? {}

				const names = new Set(props.map(({ name }) => name))

				if (!names.has('value') || !names.has('defaultValue')) continue

				if (!setsDefaultValue(await readFile(playground.file, 'utf8'))) {
					empty.push(srcRelative(playground.file))
				}
			}
		}

		expect(empty).toEqual([])
	})
})
