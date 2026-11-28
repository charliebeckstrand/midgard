// @vitest-environment node
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { srcDir, srcRelative, walkSource } from '../helpers/walk-source'

// A component page of the docs lists its examples in one order (CONVENTIONS.md
// §13.14). The Playground comes first. The features of the component come next,
// in the order of the author. The examples that show a state come after the
// features, in the order of this list. The API table comes last.
//
// The name of the file of an example gives its kind (§13.5). A name that is not
// in this list is a feature. A component page shows no Skeleton and no Glass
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

// An import of an example from its folder, such as `import Controlled from './controlled.tsx'`.
const IMPORT = /^import (\w+) from '\.\/([\w-]+)\.tsx'$/gm

// An example of the page, such as `<Example of={Controlled} />`.
const EXAMPLE = /<Example\b[^>]*\bof=\{(\w+)\}/g

/** The file names of the examples of a page, in the order of the page. */
function examples(content: string): string[] {
	const files = new Map<string, string>()

	for (const [, name, file] of content.matchAll(IMPORT)) if (name && file) files.set(name, file)

	return [...content.matchAll(EXAMPLE)].flatMap(([, name]) =>
		name ? [files.get(name) ?? name] : [],
	)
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

		expect(found).toEqual({})
	})

	it('leaves the Skeleton and the Glass examples to their own pages', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (basename(file) !== 'index.tsx') return

			for (const name of examples(content)) {
				if (name === 'skeleton' || name === 'glass') found.push(`${srcRelative(file)}: ${name}`)
			}
		})

		expect(found).toEqual([])
	})
})
