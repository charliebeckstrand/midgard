// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { HeatmapChartSeries } from '../../modules/chart/heatmap-chart/heatmap-chart-schema'
import { resolveMatrix } from '../../modules/chart/heatmap-chart/heatmap-chart-schema'

type Row = { day: string; hour: string; commits: number }

const ROWS: Row[] = [
	{ day: 'Mon', hour: '9', commits: 3 },
	{ day: 'Mon', hour: '10', commits: 5 },
	{ day: 'Tue', hour: '9', commits: 2 },
]

const SERIES = {
	xKey: 'hour',
	yKey: 'day',
	colorKey: 'commits',
	colorRange: ['#fff', '#000'],
} satisfies HeatmapChartSeries<Row>

describe('resolveMatrix', () => {
	it('pivots flat rows onto axes in first-seen order', () => {
		const matrix = resolveMatrix(ROWS, SERIES)

		expect(matrix.columns).toEqual(['9', '10'])

		expect(matrix.rows).toEqual(['Mon', 'Tue'])

		expect(matrix.values).toEqual([
			[3, 5],
			[2, null],
		])
	})

	it('leaves an absent pair null and coerces a non-finite value to null', () => {
		const matrix = resolveMatrix(
			[
				{ day: 'Mon', hour: '9', commits: 3 },
				{ day: 'Tue', hour: '10', commits: Number.NaN },
			],
			SERIES,
		)

		expect(matrix.values).toEqual([
			[3, null],
			[null, null],
		])
	})

	it('takes the last write on a repeated cell', () => {
		const matrix = resolveMatrix(
			[
				{ day: 'Mon', hour: '9', commits: 3 },
				{ day: 'Mon', hour: '9', commits: 8 },
			],
			SERIES,
		)

		expect(matrix.values).toEqual([[8]])
	})

	it('reads an axis of numbers or dates as ordered, and any other axis as names', () => {
		const matrix = resolveMatrix(
			[
				{ day: '2026-03-02', hour: 9, team: 'Core', commits: 3 },
				{ day: '2026-03-03', hour: 10, team: 'Docs', commits: 5 },
			],
			{ ...SERIES, colorKey: 'commits' },
		)

		expect(matrix.kinds).toEqual({ x: 'ordered', y: 'ordered' })

		const teams = resolveMatrix(
			[
				{ hour: 9, team: 'Core', commits: 3 },
				{ hour: 10, team: 'Docs', commits: 5 },
			],
			{ xKey: 'hour', yKey: 'team', colorKey: 'commits', colorRange: ['#fff', '#000'] },
		)

		expect(teams.kinds).toEqual({ x: 'ordered', y: 'names' })
	})

	it('writes the labels with the format of each axis, and keeps the raw keys', () => {
		const matrix = resolveMatrix(
			[
				{ day: 'Mon', hour: 9, commits: 3 },
				{ day: 'Mon', hour: 13, commits: 5 },
			],
			{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#fff', '#000'] },
			{ x: { format: (hour) => `${Number(hour) % 12} ${Number(hour) < 12 ? 'AM' : 'PM'}` } },
		)

		expect(matrix.columns).toEqual(['9 AM', '1 PM'])

		expect(matrix.keys).toEqual({ x: ['9', '13'], y: ['Mon'] })

		// A format writes text, and the hours stay in order.
		expect(matrix.kinds.x).toBe('ordered')
	})
})
