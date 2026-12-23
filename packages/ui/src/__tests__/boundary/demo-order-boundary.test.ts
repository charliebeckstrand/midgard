// @vitest-environment node
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { walkSource } from '../../../scripts/source/walk'
import { rankState, toExamples } from '../../docs/plugin/page-model.ts'
import type { PageSource } from '../../docs/plugin/page-source.ts'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A component page of the docs lists its examples in one order (CONVENTIONS.md
// §13.14). The Playground comes first. The features of the component come next,
// in the order of the author. The examples that show a state come after the
// features, in the order of `STATES` in `docs/plugin/page-model.ts`. The API
// table comes last. The docs plugin puts the states in this order, but a state
// that a page lists before a feature stays there.
//
// A component page shows no Skeleton and no Glass example: the Skeleton page
// and the Glass page show them.

// The pages of the components.
const PAGES = join(srcDir, 'docs', 'pages', 'components')

/** The names of the examples that each component page lists, by its `page.ts`. */
const LISTED = Object.entries(
	import.meta.glob<PageSource>('../../docs/pages/components/**/page.ts', {
		eager: true,
		import: 'default',
	}),
).map(([file, source]) => [file, toExamples(source).map((example) => example.file)] as const)

describe('demo order boundary', () => {
	it('lists the features of each component page before its states', () => {
		expect(LISTED.length).toBeGreaterThan(0)

		const found = LISTED.flatMap(([file, names]) => {
			const last = names.findLastIndex((name) => rankState(name) < 0)

			return names
				.slice(0, Math.max(last, 0))
				.filter((name) => rankState(name) >= 0)
				.map((name) => `${file}: ${name}`)
		})

		expect(
			found,
			'move each state here to the end of `examples`, or remove it when it has no options (CONVENTIONS §13.14)',
		).toEqual([])
	})

	// A Controlled example is the instance of the playground with one state
	// (§13.14). The state has the name of the prop of its controlled pair:
	// `value`, `checked`, or `open`.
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
		const found = LISTED.flatMap(([file, names]) =>
			names
				.filter((name) => name === 'skeleton' || name === 'glass')
				.map((name) => `${file}: ${name}`),
		)

		expect(
			found,
			'remove the Skeleton and the Glass examples from a component page: the Skeleton page and the Glass page show them',
		).toEqual([])
	})
})
