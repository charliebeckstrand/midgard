import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Context-name boundary.
//
// The name that a context gets from `createContext` is its name in React
// DevTools and in the error of a missing provider. A unit that splits its
// state into several contexts gives each context its own name, such as
// `MenuState` and `MenuPointer`. When six contexts share the name `Menu`,
// DevTools shows six `<Menu>` entries, and a missing provider gives the same
// error for each of them.

/** A call of `createContext`, with its type argument, up to the name. */
const CALL = /\bcreateContext\s*(?:<[^;]{0,300}?>)?\s*\(\s*['"]([^'"]+)['"]/g

describe('context-name boundary', () => {
	it('gives each context its own name', () => {
		const sites = new Map<string, string[]>()

		walkSource(
			srcDir,
			(path, source) => {
				const text = stripSourceComments(source)

				for (const match of text.matchAll(CALL)) {
					const name = match[1] as string

					sites.set(name, [...(sites.get(name) ?? []), srcRelative(path)])
				}
			},
			undefined,
			isSourceFile,
		)

		const shared = [...sites]
			.filter(([, at]) => at.length > 1)
			.map(([name, at]) => `${name}: ${at.join(', ')}`)

		expect(sites.size, 'the scan finds no createContext call').toBeGreaterThan(100)

		expect(
			shared,
			`context names that more than one createContext call gives. Give each context of the unit its own name, such as MenuState and MenuPointer:\n  ${shared.join('\n  ')}`,
		).toEqual([])
	})
})
