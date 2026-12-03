// @vitest-environment node
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { walkSource } from '../../../scripts/source/walk'
import { readExamples } from '../helpers/page-examples.ts'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A component page of the docs lists its examples in one order (CONVENTIONS.md
// §13.14). The Playground comes first. The features of the component come next,
// in the order of the author. The examples that show a state come after the
// features, in the order of this list. The API table comes last.
//
// The name of the file of an example gives its kind (§13.5). A name that is not
// in this list is a feature. An `ExampleState` has the file name of its state,
// such as `disabled`. A component page shows no Skeleton and no Glass
// example: the Skeleton page and the Glass page show them.
const STATES: readonly (readonly [kind: string, test: (name: string) => boolean])[] = [
	['controlled', (name) => name === 'controlled'],
	['disabled', (name) => name === 'disabled'],
	['disabled part', (name) => name.startsWith('disabled-')],
	['read-only', (name) => name === 'read-only'],
	['validation', (name) => name === 'validation' || name === 'invalid-message'],
	['in a form', (name) => name === 'in-a-form' || name === 'in-a-field'],
]

// The rank of an example: 0 for a feature, and the place in STATES plus 1 for a state.
function rank(name: string): number {
	return STATES.findIndex(([, test]) => test(name)) + 1
}

// The pages of the components.
const PAGES = join(srcDir, 'docs', 'pages', 'components')

/** The file names of the examples of a page, in the order of the page. */
function examples(content: string): string[] {
	return readExamples(content).map(({ name }) => name)
}

describe('demo order boundary', () => {
	it('lists the features of each component page before its states, and the states in order', () => {
		const found: Record<string, string[]> = {}

		walkSource(PAGES, (file, content) => {
			if (basename(file) !== 'index.tsx') return

			const names = examples(content)

			const sorted = names
				.map((name, index) => ({ name, index }))
				.sort((a, b) => rank(a.name) - rank(b.name) || a.index - b.index)
				.map(({ name }) => name)

			if (sorted.join() !== names.join()) found[srcRelative(file)] = sorted
		})

		expect(
			found,
			'list the examples of each page as the sorted order here gives them: the features first, then the states in the order of STATES (CONVENTIONS §13.14)',
		).toEqual({})
	})

	// A Controlled example shows its Actions on each load (§13.14).
	// `ExampleControlled` throws for an example from any other file.
	it('shows each Controlled example in ExampleControlled', () => {
		const found: string[] = []

		walkSource(join(srcDir, 'docs', 'pages'), (file, content) => {
			for (const { frame, name } of readExamples(content)) {
				if (name === 'controlled' && frame !== 'ExampleControlled') {
					found.push(`${srcRelative(file)}: ${frame}`)
				}
			}
		})

		expect(found, 'show each Controlled example in ExampleControlled (CONVENTIONS §13.14)').toEqual(
			[],
		)
	})

	// A Controlled example is the instance of the playground with one state
	// (§13.14). The state has the name of the prop of its controlled pair, as
	// `state-presence-boundary.test.ts` reads the pairs: `value`, `checked`, or `open`.
	it('keeps one state in each Controlled example, with the name of its prop', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (basename(file) !== 'controlled.tsx') return

			const states = content.match(/\buseState\b(?=[<(])/g) ?? []

			const named = /const \[(value|checked|open), set(\w+)\] = useState\b/.exec(content)

			if (states.length !== 1 || !named || named[2]?.toLowerCase() !== named[1]) {
				found.push(srcRelative(file))
			}
		})

		expect(
			found,
			'keep one useState in each Controlled example, named for the prop of its pair: value, checked, or open (CONVENTIONS §13.14)',
		).toEqual([])
	})

	// A Validation example shows the error state of one field, with a Message
	// that tells the reader what to do (§13.4, §13.14).
	it('shows one field in the error state in each Validation example', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (basename(file) !== 'validation.tsx') return

			const fields = content.match(/<Field\b/g) ?? []

			const severities = content.match(/severity="\w+"/g) ?? []

			if (
				fields.length !== 1 ||
				severities.join() !== 'severity="error"' ||
				!content.includes('<Message>')
			) {
				found.push(srcRelative(file))
			}
		})

		expect(
			found,
			'show one Field with severity="error" and a Message in each Validation example (CONVENTIONS §13.4, §13.14)',
		).toEqual([])
	})

	it('leaves the Skeleton and the Glass examples to their own pages', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (basename(file) !== 'index.tsx') return

			for (const name of examples(content)) {
				if (name === 'skeleton' || name === 'glass') found.push(`${srcRelative(file)}: ${name}`)
			}
		})

		expect(
			found,
			'remove the Skeleton and the Glass examples from a component page: the Skeleton page and the Glass page show them',
		).toEqual([])
	})
})
