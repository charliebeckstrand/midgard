import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Chart-hole boundary.
//
// A chart can put content in a clear hole of its marks: the center of a donut,
// or the hemicycle of a seat chart. The content must fit the hole, so it never
// covers a mark, and it must not show when it is too small to read. The rule
// has one home, `ChartHole` in `modules/chart/engine/chart-hole.tsx`. A chart
// that puts its own layer over a hole skips the fit, so no file but the home
// writes the `chart-center` slot.

/** The one file that owns the rule. */
const HOME = 'modules/chart/engine/chart-hole.tsx'

/** The slot of the layer over a hole. */
const HOLE_SLOT = /data-slot=["']chart-center["']/

describe('chart-hole boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	it('writes the hole layer only in its home', () => {
		const writers = [...files]
			.filter(([path, code]) => !path.includes('__tests__') && HOLE_SLOT.test(code))
			.map(([path]) => path)

		expect(writers).toEqual([HOME])
	})
})
