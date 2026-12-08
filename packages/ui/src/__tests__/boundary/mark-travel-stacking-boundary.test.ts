import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// The stacking of a mark that travels.
//
// While a `Mark` travels (`data-traveling`), its item goes under the other items, or its
// ring goes over them. Each unit wrote its own class for the rule, and Stepper had none,
// so its fill painted over the glyph of the step that it left. `kasane.travel` holds the
// rule, and each unit spreads it.
//
// No file but `recipes/kiso/kasane/travel.ts` spells a z-index behind `data-traveling`.
// The docs pages are out of the scan: a demo composes the public components, and the
// recipes are internal.

// Every layer that spells Tailwind classes.
const SCAN_ROOTS = [
	join(srcDir, 'recipes'),
	join(srcDir, 'components'),
	join(srcDir, 'modules'),
	join(srcDir, 'plot'),
	join(srcDir, 'primitives'),
	join(srcDir, 'structure'),
	join(srcDir, 'layouts'),
	join(srcDir, 'hooks'),
	join(srcDir, 'providers'),
].filter((root) => existsSync(root))

/** The one file that spells the stacking of a mark that travels. */
const HOME = 'recipes/kiso/kasane/travel.ts'

/**
 * A z-index class behind the traveling state, in each form of the variant: `data-traveling:`,
 * `data-[traveling]:`, or `has-[[data-traveling]]:`, and in each form of the class: `z-1`, `-z-1`, or
 * `[z-index:1]`.
 */
const TRAVEL_Z = /traveling[^\s'"`]*:(?:-?z-|\[z-index:)/

describe('mark travel stacking boundary', () => {
	it('spells the stacking of a mark that travels only in kasane', () => {
		const violations: string[] = []

		for (const root of SCAN_ROOTS) {
			walkSource(root, (path, source) => {
				if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

				const rel = srcRelative(path)

				if (rel === HOME) return

				// Prose that names the class is not a use of it.
				if (TRAVEL_Z.test(stripSourceComments(source))) violations.push(rel)
			})
		}

		expect(
			violations,
			`files spelling a z-index behind data-traveling (spread \`kasane.travel\` instead):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
