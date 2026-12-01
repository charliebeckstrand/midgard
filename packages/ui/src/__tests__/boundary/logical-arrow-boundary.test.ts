import { transformWithOxc } from 'vite'
import { describe, expect, it } from 'vitest'
import {
	docsSites,
	srcDir,
	srcRelative,
	stripSourceComments,
	walkSource,
} from '../helpers/walk-source'

// Logical-arrow boundary.
//
// A horizontal arrow key that steps through the reading order swaps in a
// right-to-left layout. The rule has one home, `hooks/a11y/logical-arrow.ts`.
// `useA11yRoving` applies it for each of its users. Before, only the grid read
// the direction, and every other handler kept `ArrowRight` as "next".
//
// So each file that spells `ArrowLeft` or `ArrowRight` in code either imports
// the rule, or is on the list below with the reason its axis is physical. A new
// handler therefore cannot bypass the rule by accident.

/** The one file that owns the rule. */
const HOME = 'hooks/a11y/logical-arrow.ts'

/** Files whose horizontal arrows stay physical, each with the reason. */
const PHYSICAL: Record<string, string> = {
	'components/calendar/use-calendar-focus.ts':
		'the key set that a sealed calendar swallows has no direction; roving moves the focus',
	'utilities/keyboard-navigation.ts':
		'index math only; useA11yRoving hands it the key after the rule has run',
	'components/color/color-slider.tsx': 'the track is placed with `left: %` and does not mirror',
	'components/color/color-area.tsx': 'the saturation axis is physical and does not mirror',
	'hooks/use-panel-resize.ts': 'the panel docks to a physical side',
	'modules/chart/engine/use-chart-keyboard.ts': 'the chart axes do not mirror',
	'modules/chart/engine/chart-legend/range-legend.tsx':
		'the scale bar is placed with `left: %` and does not mirror',
	'modules/map/engine/map-keyboard/cursor.ts': 'ArrowRight moves the map cursor east',
	'modules/grid/engine/grid-cursor/keys.ts':
		'index math only; useGridNavigation hands it the key after the rule has run',
	'modules/kanban/engine/kanban-navigation.ts':
		'index math only; useKanbanKeyboard hands it the key after the rule has run',
	'modules/dashboard/use-dashboard-tile-drag.ts':
		'the lift names a side of the screen; `stepTile` turns it into columns with `inlineSign`',
	'modules/dashboard/dashboard-resize-handle.tsx':
		'moves the edge on screen; the resize applies `inlineSign`',
}

/** A horizontal arrow spelled as a string or as an object key. */
const HORIZONTAL_ARROW = /(['"`]Arrow(?:Left|Right)['"`]|^\s*Arrow(?:Left|Right)\s*:)/m

const IMPORTS_RULE = /from '(?:\.\.?\/)+(?:hooks\/)?a11y\/logical-arrow'|from '\.\/logical-arrow'/

/**
 * Every source file that spells a horizontal arrow in its runtime code, and
 * whether it imports the rule. A type, such as the union of the icon names of
 * `primitives/glyph/types.ts`, handles no key, so the scan reads each file with
 * its types removed.
 */
async function arrowFiles(): Promise<Map<string, boolean>> {
	const candidates: [path: string, rel: string, source: string][] = []

	walkSource(
		srcDir,
		(path, source) => {
			if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

			const rel = srcRelative(path)

			if (rel === HOME) return

			// Prose that names the key is not a use of it.
			if (HORIZONTAL_ARROW.test(stripSourceComments(source))) candidates.push([path, rel, source])
		},
		docsSites,
	)

	const files = new Map<string, boolean>()

	for (const [path, rel, source] of candidates) {
		const { code } = await transformWithOxc(source, path, {
			lang: path.endsWith('x') ? 'tsx' : 'ts',
			jsx: 'preserve',
		})

		if (HORIZONTAL_ARROW.test(stripSourceComments(code))) files.set(rel, IMPORTS_RULE.test(source))
	}

	return files
}

describe('logical-arrow boundary', () => {
	it('routes every reading-order arrow through the rule', async () => {
		const violations = [...(await arrowFiles())]
			.filter(([rel, imports]) => !imports && !(rel in PHYSICAL))
			.map(([rel]) => rel)

		expect(
			violations,
			`files reading ArrowLeft/ArrowRight without \`logicalArrowKey\` (import it from \`hooks/a11y/logical-arrow\`, or list the file in PHYSICAL with the reason its axis does not mirror):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('lists only files that still read a physical arrow', async () => {
		const files = await arrowFiles()

		const stale = Object.keys(PHYSICAL).filter((rel) => files.get(rel) !== false)

		expect(stale, `PHYSICAL entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})
