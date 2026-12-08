import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// A component that a tooltip can describe takes the one `tooltip` prop of
// `TooltipProp` (`components/tooltip/tooltip-prop.ts`). The object form holds
// each option, so no props type declares a `tooltip` prop of its own or a
// sibling prop such as `tooltipPlacement`.

/** The shipped source. Tests, benchmarks, and the docs app are not in it. */
const SCAN_DIRS = ['components', 'layouts', 'modules', 'plot', 'primitives', 'structure']

/** The one declaration of the prop. */
const HOME = 'components/tooltip/tooltip-prop.ts'

/**
 * The files that declare a `tooltip` prop with another meaning. Each row gives
 * the meaning.
 */
const OTHER_MEANING = new Map([
	['components/listbox/listbox-truncate.ts', 'the flag that shows the whole truncated value'],
	['modules/chart/engine/types.ts', 'the readout of the pointed series or slice'],
	['modules/chart/choropleth-chart/choropleth-chart.tsx', 'the readout of the pointed region'],
	['modules/map/map-plat.tsx', 'the readout of the pointed region'],
])

/** The files of the components and the options types that take `TooltipProp`. */
const ADOPTERS = [
	'components/avatar/avatar.tsx',
	'components/badge/badge.tsx',
	'components/button/button.tsx',
	'components/copy-button/copy-button.tsx',
	'components/icon/icon.tsx',
	'components/icon-button/icon-button.tsx',
	'components/kbd/kbd.tsx',
	'components/link/link.tsx',
	'components/pagination/pagination-nav-button.tsx',
	'components/pagination/pagination-page.tsx',
	'components/swatch/swatch.tsx',
	'components/tabs/tab.tsx',
	'components/time-ago/time-ago.tsx',
	'modules/grid/types.ts',
]

const DECLARATION = /^\s*(tooltip\w*)\?:/gm

/** Each optional `tooltip` prop or `tooltip*` prop in the shipped source, as `file → name`. A required prop is internal. */
function declarations(): string[] {
	const found: string[] = []

	for (const dir of SCAN_DIRS) {
		walkSource(join(srcDir, dir), (file, content) => {
			if (!isSourceFile(file)) return

			const rel = srcRelative(file)

			for (const match of content.matchAll(DECLARATION)) found.push(`${rel} → ${match[1]}`)
		})
	}

	return found
}

describe('tooltip prop boundary', () => {
	it('declares the tooltip prop in one place', () => {
		const stray = declarations().filter((entry) => {
			const [file, name] = entry.split(' → ')

			if (file === HOME) return false

			return !(name === 'tooltip' && file !== undefined && OTHER_MEANING.has(file))
		})

		expect(
			stray,
			`take \`TooltipProp\` and its object form (${HOME}):\n  ${stray.join('\n  ')}`,
		).toEqual([])
	})

	it('each other meaning still declares a tooltip prop', () => {
		const files = new Set(declarations().map((entry) => entry.split(' → ')[0]))

		const stale = [...OTHER_MEANING.keys()].filter((file) => !files.has(file))

		expect(stale, `entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})

	it('each adopter takes TooltipProp', () => {
		const missing = ADOPTERS.filter((file) => {
			const content = readFileSync(join(srcDir, file), 'utf8')

			return !/\bTooltipProp\b/.test(content)
		})

		expect(missing, `add \`TooltipProp\` to the props type:\n  ${missing.join('\n  ')}`).toEqual([])
	})
})
