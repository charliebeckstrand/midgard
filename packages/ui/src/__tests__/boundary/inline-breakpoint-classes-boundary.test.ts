// @vitest-environment node

import { compile } from '@tailwindcss/node'
import { describe, expect, it } from 'vitest'
import {
	MIN_BREAKPOINTS,
	inlineBreakpointClasses,
} from '../../../scripts/source/breakpoint-classes'
import { noop } from '../../utilities/noop'
import { uiRoot } from '../helpers/walk-source'

// `scripts/source/breakpoint-classes.ts` reads the `@source inline(...)` rules
// of `ui/tailwind.css` and expands their patterns. A consumer takes out of its
// CSS the classes of that list that it cannot make. This test holds the reader
// to Tailwind: with each class of the list taken out, Tailwind builds none.

const ENTRY = `@import 'tailwindcss';\n@import './styles/tailwind.css';`

/** The CSS of the utilities that Tailwind builds for no candidate. */
async function utilities(entry: string): Promise<string> {
	const compiler = await compile(entry, { base: uiRoot, onDependency: noop })

	return /@layer utilities \{[\s\S]*?\n\}/.exec(compiler.build([]))?.[0] ?? ''
}

describe('the inline breakpoint classes of ui/tailwind.css', () => {
	it('are the list that the reader gives', async () => {
		const excluded = inlineBreakpointClasses().map(
			(name) => `@source not inline('{${MIN_BREAKPOINTS.join(',')}}:${name}');`,
		)

		expect(await utilities(ENTRY)).toContain('.sm\\:grid-cols-2')

		expect(await utilities(`${ENTRY}\n${excluded.join('\n')}`)).toBe('')
	})
})
