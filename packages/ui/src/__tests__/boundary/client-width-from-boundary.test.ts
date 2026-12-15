import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Client-width-from boundary.
//
// A container query that agrees with `clientWidth`, which rounds to whole px,
// starts half a pixel early. The edge has one home,
// `utilities/client-width-from.ts`. Before, each chart, plot, and
// ColumnPicker rule wrote `width - 0.5` again.
//
// A file that writes a container query does not subtract half a pixel itself.
// It calls `clientWidthFrom`.

/** The one file that owns the edge. */
const HOME = 'utilities/client-width-from.ts'

/** A file that writes a container query. */
const CONTAINER_QUERY = /@container\b/

/** A half-pixel edge by hand. A Tailwind class such as `w-0.5` has no space before the minus. */
const HALF_PIXEL = /\s-\s*0\.5(?:px)?\b/

describe('client-width-from boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	files.delete(HOME)

	it('takes each half-pixel edge of a container query from the home', () => {
		const violations = [...files]
			.filter(([, code]) => CONTAINER_QUERY.test(code) && HALF_PIXEL.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that write a half-pixel container-query edge by hand (call \`clientWidthFrom\` from \`utilities/client-width-from\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
