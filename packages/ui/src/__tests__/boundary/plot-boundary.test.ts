import { describe, expect, it } from 'vitest'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { parseImports, resolveSource } from '../helpers/source-imports'
import { srcDir, srcRelative } from '../helpers/walk-source'

// The chart and the map share one plot layer, `plot/` (REFERENCE.md §1). A part
// that both modules read lives there, so neither module reads the other.
// The map never imports the chart. The chart never imports the map, except for
// the choropleth, which is a chart that draws a map. A type import counts,
// because it ties the two modules together as a value import does.

/** An edge between two modules that no file may make, and the files that may. */
type Rule = { from: string; to: string; except: readonly string[] }

const RULES: readonly Rule[] = [
	{ from: 'modules/map/', to: 'modules/chart/', except: [] },
	{ from: 'modules/chart/', to: 'modules/map/', except: ['modules/chart/choropleth-chart/'] },
]

/** Each import that breaks `rules`, as `file → target`. */
function crossings(rules: readonly Rule[]): string[] {
	const found: string[] = []

	walkSource(srcDir, (file, content) => {
		if (!isSourceFile(file)) return

		const from = srcRelative(file)

		const rule = rules.find(
			(each) => from.startsWith(each.from) && !each.except.some((path) => from.startsWith(path)),
		)

		if (!rule) return

		for (const { specifier } of parseImports(content)) {
			if (!specifier.startsWith('.')) continue

			const target = resolveSource(file, specifier)

			if (target && srcRelative(target).startsWith(rule.to)) {
				found.push(`${from} → ${srcRelative(target)}`)
			}
		}
	})

	return found
}

describe('plot boundary', () => {
	it('the map and the chart read each other only through the choropleth', () => {
		const found = crossings(RULES)

		expect(
			found,
			`move the shared part to plot/, or read it from there:\n  ${found.join('\n  ')}`,
		).toEqual([])
	})

	it('counts a type import', () => {
		// The one import of `plot` in the map context is a type import.
		expect(crossings([{ from: 'modules/map/context.ts', to: 'plot/', except: [] }])).toEqual([
			'modules/map/context.ts → plot/press.ts',
		])
	})
})
