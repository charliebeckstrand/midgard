// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	contentBodyRules,
	legendBeforeFit,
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
