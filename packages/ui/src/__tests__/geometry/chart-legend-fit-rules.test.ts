// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	contentBodyRules,
	legendBeforeFit,
	stackedLegendRows,
} from '../../modules/chart/engine/chart-legend/fit-rules'
import type { ChartLegendItem } from '../../modules/chart/engine/chart-legend/legend'

const ITEMS: ChartLegendItem[] = ['Revenue', 'Costs', 'Margin'].map((label, index) => ({
	index,
	label,
	swatch: 'rect',
	swatchClass: '',
}))

const more = (hidden: number) => `+${hidden}`

describe('legendBeforeFit', () => {
	const base = { id: 'legend', items: ITEMS, rows: 1, legendWidth: 300, fitted: false, more }

	// The query starts half a pixel early, where `clientWidth` first reads the legend width.
	it('takes two rows from the client width of the legend width', () => {
		const fit = legendBeforeFit({ ...base, beside: false })

		expect(fit?.rules).toContain('(width >= 299.5px)')
	})

	it('keeps the cap of the row of a beside panel at each width', () => {
		const fit = legendBeforeFit({ ...base, beside: true })

		expect(fit?.rules).not.toContain('299.5px')
	})
})

describe('contentBodyRules', () => {
	it('takes the wide margins from the client width of their step', () => {
		const rules = contentBodyRules('legend', ITEMS, {
			mode: 'content',
			offset: -40,
			min: 80,
			wide: { offset: -20, min: 100, from: 480 },
		})

		expect(rules).toContain('479.5px')

		expect(rules).not.toContain('480px')
	})
})

describe('stackedLegendRows', () => {
	it('counts the rows that the switches take at each width', () => {
		const rowsAt = stackedLegendRows(ITEMS)

		expect(rowsAt(600, 2)).toBe(1)

		expect(rowsAt(150, 3)).toBe(2)

		expect(rowsAt(60, 5)).toBe(3)
	})

	it('stops at the cap', () => {
		expect(stackedLegendRows(ITEMS)(60, 2)).toBe(2)
	})

	it('keeps the room of a readout in each switch', () => {
		const read = ITEMS.map((item) => ({ ...item, detail: '1' }))

		expect(stackedLegendRows(read)(300, 3)).toBe(1)

		expect(stackedLegendRows(read, ['1,000'])(300, 3)).toBe(2)
	})

	it('keeps one row with no legend, and with a name that the table does not know', () => {
		expect(stackedLegendRows(null)(60, 3)).toBe(1)

		const unknown = ITEMS.map((item) => ({ ...item, label: '売上高' }))

		expect(stackedLegendRows(unknown)(60, 3)).toBe(1)
	})

	it('fills the cap with more switches than the server cuts', () => {
		const many = Array.from(
			{ length: 65 },
			(_, index) => ({ ...ITEMS[0], index }) as ChartLegendItem,
		)

		expect(stackedLegendRows(many)(10_000, 4)).toBe(4)
	})
})
