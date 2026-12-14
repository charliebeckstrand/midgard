import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The callout badge of a bar chart under forced colors. Each bar fills there
 * with a hatched tile, and the fill of a solid or a soft badge goes. So the
 * badge of each variant keeps a solid outline as its edge, and its text takes
 * `CanvasText`. The fine half is `../../modules/chart-callout.test.tsx`.
 */

const rows = [
	{ member: 'Maya', completed: 19 },
	{ member: 'Priya', completed: 87 },
]

describe('chart callout under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(['solid', 'soft', 'outline'] as const)(
			'keeps an edge and system text on a %s badge',
			(variant) => {
				const { container } = renderUI(
					<BarChart
						aria-label="Items completed"
						data={rows}
						series={[{ xKey: 'member', yKey: 'completed' }]}
						references={[
							{ category: 'Priya', label: '+12%', mark: 'callout', variant, color: 'green' },
						]}
						width={360}
					/>,
				)

				const badge = getComputedStyle(getSlot(getSlot(container, 'chart-callout'), 'badge'))

				expect(badge.outlineStyle).toBe('solid')

				expect(badge.outlineWidth).toBe('1px')

				expect(badge.color).toBe(systemColor('CanvasText'))
			},
		)
	})
})
