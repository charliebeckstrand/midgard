// @vitest-environment node
import { describe, expect } from 'vitest'
import type { DensityStep } from '../../core/density/steps.ts'
import { densitySteps, isDensityStep } from '../../core/density/steps.ts'
import { it } from '../../docs/__tests__/helpers/extractor.ts'
import type { ApiExtractor, PropApi } from '../../docs/plugin/api.ts'
import { barrels } from '../helpers/public-barrels.ts'
import { SIZE_AXES } from '../helpers/size-axes.ts'

// The extractor keeps one TypeScript server and a cache of the API data per
// worker. Keep these checks in one file so they share that cache on each run.
// Each check still reads only the layers that its rule covers.

// The API table of a page shows the TSDoc summary of each prop and each event.
// A prop with no summary gives a row with no text. This test finds each such
// prop of the public barrels. `className` and `children` need no summary,
// because each component takes them with one meaning.

const SUMMARY_ROOTS = [
	'components',
	'layouts',
	'modules',
	'plot',
	'primitives',
	'providers',
	'structure',
]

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

	for (const barrel of barrels(SUMMARY_ROOTS)) {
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

// The playground shows what a component renders when a prop is omitted. It
// reads the `@defaultValue` tag of each prop whose type is a union of
// literals. A tag that is code names the value. A tag that is a sentence and
// starts with code names the value that the component takes when no context
// sets it. Any other sentence tells the playground that the omitted prop is
// no value, and the field shows "None". A prop with no tag would show "None"
// in error, so this test finds it. A density step needs no tag, because the
// playground takes the step of the scope.

const DEFAULT_ROOTS = ['components', 'modules', 'plot', 'primitives', 'providers', 'structure']

/** Whether the prop has a `@defaultValue` tag: code in `default`, or a sentence at the end of `description`. */
function isTagged(prop: PropApi): boolean {
	return prop.default !== undefined || /(^|\n\n)Default: /.test(prop.description ?? '')
}

/** Whether the strings of the prop are all density steps, as on a `size` axis. */
function isDensityAxis(prop: PropApi): boolean {
	const strings = (prop.values ?? []).filter((value) => typeof value === 'string')

	return strings.length > 0 && strings.every(isDensityStep)
}

/** Each optional union of literals with no tag, as `Component.prop`. */
async function untagged(extractor: ApiExtractor): Promise<string[]> {
	const found: string[] = []

	for (const barrel of barrels(DEFAULT_ROOTS)) {
		for (const component of Object.values(await extractor.extract(barrel))) {
			for (const prop of component.props) {
				if (!prop.values || prop.required || prop.deprecated !== undefined) continue

				if (isDensityAxis(prop) || isTagged(prop)) continue

				found.push(`${component.name}.${prop.name}`)
			}
		}
	}

	return found
}

describe('default tags', () => {
	it('tags the default of each optional union of literals', { timeout: 120_000 }, async ({
		extractor,
	}) => {
		expect(await untagged(extractor)).toEqual([])
	})
})

// The distinct-steps gate renders each step of each `size` axis in
// `SIZE_AXES`. This test holds that list equal to the API data that the docs
// plugin makes, so the gate cannot miss an axis. A `size` axis is a `size`
// prop whose string literals are all density steps. A number member, as on
// Icon, does not count.

const SIZE_ROOTS = ['components', 'modules', 'plot', 'structure']

/**
 * The string literals of a prop. A union of literals gives them in `values`.
 * A union with another member, such as `'sm' | 'md' | number`, gives its text
 * in `type`.
 */
function getStrings(prop: PropApi): string[] {
	if (prop.values) return prop.values.filter((value) => typeof value === 'string')

	return (prop.type ?? '')
		.split('|')
		.map((member) => member.trim())
		.flatMap((member) => /^'([^']*)'$/.exec(member)?.[1] ?? [])
}

/** The steps of each `size` axis in the API data, in step order. */
async function sizeAxesOfApi(extractor: ApiExtractor): Promise<Record<string, DensityStep[]>> {
	const axes: Record<string, DensityStep[]> = {}

	for (const barrel of barrels(SIZE_ROOTS)) {
		for (const component of Object.values(await extractor.extract(barrel))) {
			const size = component.props.find((prop) => prop.name === 'size')

			const literals = size ? getStrings(size) : []

			if (literals.length === 0 || !literals.every(isDensityStep)) continue

			axes[component.name] = densitySteps.filter((step) => literals.includes(step))
		}
	}

	return axes
}

describe('size axes', () => {
	it('lists each size axis of the API data', { timeout: 60_000 }, async ({ extractor }) => {
		const listed = Object.fromEntries(
			Object.entries(SIZE_AXES).map(([name, steps]) => [name, [...steps]]),
		)

		expect(listed).toEqual(await sizeAxesOfApi(extractor))
	})
})
