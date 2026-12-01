import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// App gap boundary.
//
// The gap of a layout follows the density of the reader. A structure unit
// (Flex, Stack, Columns, Split) takes its gap from the `gap` prop, on the
// shared spacing scale, and each stop of the scale steps with the nearest
// density scope. A `gap-*` or `space-*` class has the same length at each
// step, and a class on a ui component overrides the gap that the component
// steps. So the docs app writes no gap class. A layout with a gap is a
// structure unit, and a component keeps its own gap.

/** A gap or a space class, with any variant prefix: `gap-4`, `sm:gap-x-2`, `space-y-6`, `-space-x-1`. */
const GAP_CLASS = /(?<![\w[-])-?(?:gap|gap-x|gap-y|space-x|space-y)-(?:\d|px\b|\[|\()/

describe('app gap boundary', () => {
	const files = sourceFiles([join(srcDir, 'docs')], srcRelative)

	it('reads the source of the docs app', () => {
		// A walk that read no file would pass the case below with an empty list.
		expect(files.size).toBeGreaterThan(100)
	})

	it('writes no gap class in the docs app', () => {
		const violations = [...files].flatMap(([key, code]) =>
			code
				.split('\n')
				.flatMap((line, index) =>
					GAP_CLASS.test(line) ? [`${key}:${index + 1}: ${line.trim()}`] : [],
				),
		)

		expect(
			violations,
			`lines with a gap class (use the \`gap\` prop of Flex, Stack, Columns, or Split, and let a ui component keep its own gap):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
