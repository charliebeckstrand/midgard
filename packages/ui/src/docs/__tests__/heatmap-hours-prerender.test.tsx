// @vitest-environment jsdom
// `serverMarkup` parses the server markup into a DOM node.

import type { ComponentType } from 'react'
import { describe, expect, it } from 'vitest'
import { serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { allBySlot } from '../../__tests__/helpers/slot-queries.ts'
import Activity from '../pages/modules/chart/heatmap/activity.tsx'
import Animated from '../pages/modules/chart/heatmap/animated.tsx'
import SelectACell from '../pages/modules/chart/heatmap/select-a-cell.tsx'

// The hour of each column is the text of a time, which waits for hydration.
// The prerender paints no hour, so hydration adds the hours and changes no
// text that the server painted.

const examples: [string, ComponentType][] = [
	['Activity', Activity],
	['Animated', Animated],
	['SelectACell', SelectACell],
]

describe('heatmap hour examples in the prerender', () => {
	it.each(examples)('%s paints the days and no hour', (_, Example) => {
		const labels = allBySlot(serverMarkup(<Example />), 'chart-prepaint').flatMap((layer) =>
			[...layer.querySelectorAll('text')].map((text) => text.textContent),
		)

		expect(labels).toContain('Mon')

		expect(labels.join(' ')).not.toMatch(/\d/)
	})
})
