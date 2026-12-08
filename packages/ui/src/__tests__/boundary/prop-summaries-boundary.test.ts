// @vitest-environment node
import { describe, expect } from 'vitest'
import { it } from '../../docs/__tests__/helpers/extractor.ts'
import type { ApiExtractor, PropApi } from '../../docs/plugin/api.ts'
import { barrels } from '../helpers/public-barrels.ts'

// The API table of a page shows the TSDoc summary of each prop and each event.
// A prop with no summary gives a row with no text. This test finds each such
// prop of the public barrels. `className` and `children` need no summary,
// because each component takes them with one meaning.

// The folders whose units have API data, as `src/<root>/<name>/index.ts`.
const ROOTS = ['components', 'layouts', 'modules', 'plot', 'primitives', 'providers', 'structure']

// The props that need no summary.
const EXEMPT: ReadonlySet<string> = new Set(['className', 'children'])

/**
 * Whether the prop has a summary. The extractor puts a `@defaultValue` tag
 * that is a sentence at the end of `description`, after the summary. Thus a
 * description that starts with that sentence has no summary.
 */
function hasSummary(prop: PropApi): boolean {
	return prop.description !== undefined && !prop.description.startsWith('Default: ')
}

/** Each prop and each event with no summary, as `Component.prop`. */
async function unsummarized(extractor: ApiExtractor): Promise<string[]> {
	const found: string[] = []

	for (const barrel of barrels(ROOTS)) {
		for (const component of Object.values(await extractor.extract(barrel))) {
			for (const prop of [...component.props, ...component.events]) {
				if (EXEMPT.has(prop.name) || hasSummary(prop)) continue

				found.push(`${component.name}.${prop.name}`)
			}
		}
	}

	return found
}

describe('prop summaries', () => {
	it('gives each public prop and event a summary', { timeout: 120_000 }, async ({ extractor }) => {
		expect(await unsummarized(extractor)).toEqual([])
	})
})
