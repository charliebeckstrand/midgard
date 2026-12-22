// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readoutToCsv } from '../../modules/chart/engine/chart-export'
import { readoutCell } from '../../modules/chart/engine/chart-series'

/**
 * The CSV export writes the same category × series grid as the hidden data
 * table. The formula-lead guards live beside the context menu that calls it.
 */
describe('readoutToCsv grid', () => {
	it('writes an empty cell where a series has no value for a category', () => {
		const csv = readoutToCsv({
			categories: ['Q1', 'Q2', 'Q3'],
			rows: [
				{ label: 'Revenue', swatchClass: '', swatch: 'rect', values: ['10', '20', '30'] },
				{ label: 'Margin', swatchClass: '', swatch: 'rect', values: ['4'] },
			],
		})

		expect(csv.split('\r\n')).toEqual([',Revenue,Margin', 'Q1,10,4', 'Q2,20,', 'Q3,30,'])
	})

	it('writes an empty cell for a gap that the table shows as a dash', () => {
		const csv = readoutToCsv({
			categories: ['Q1', 'Q2'],
			rows: [
				{
					label: 'Revenue',
					swatchClass: '',
					swatch: 'rect',
					values: [readoutCell(10, String), readoutCell(null, String)],
				},
			],
		})

		expect(csv.split('\r\n')).toEqual([',Revenue', 'Q1,10', 'Q2,'])
	})

	it('writes the corner of the readout into the first header cell', () => {
		const csv = readoutToCsv({
			corner: 'Commits',
			categories: ['9'],
			rows: [{ label: 'Mon', swatchClass: '', swatch: 'rect', values: ['1'] }],
		})

		expect(csv.split('\r\n')).toEqual(['Commits,Mon', '9,1'])
	})
})
