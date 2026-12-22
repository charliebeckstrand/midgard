import '../setup/grid-modules'
import { describe, expect, it } from 'vitest'
import { Grid } from '../../modules/grid'
import {
	aggregateColumn,
	aggregateLabelSpan,
	cachedAggregate,
	formatAggregate,
	hasAggregation,
} from '../../modules/grid/engine/grid-aggregate'
import { pinnedSpanProps } from '../../modules/grid/engine/grid-pin/styles'
import type { GridColumnPinning } from '../../modules/grid/engine/grid-table/pinning-view'
import type { GridColumn } from '../../modules/grid/types'
import { renderUI, screen, setupUser } from '../helpers'

type Sale = { id: number; region: string; units: number; revenue: number; margin: number }

const sales: Sale[] = [
	{ id: 1, region: 'West', units: 10, revenue: 100, margin: 40 },
	{ id: 2, region: 'West', units: 30, revenue: 300, margin: 90 },
	{ id: 3, region: 'East', units: 20, revenue: 260, margin: 65 },
	{ id: 4, region: 'East', units: 40, revenue: 540, margin: 130 },
]

const columns: GridColumn<Sale>[] = [
	{ id: 'region', title: 'Region', cell: (row) => row.region, value: (row) => row.region },
	{
		id: 'units',
		title: 'Units',
		cell: (row) => String(row.units),
		value: (row) => row.units,
		aggregate: 'sum',
	},
	{
		id: 'revenue',
		title: 'Revenue',
		cell: (row) => `$${row.revenue}`,
		value: (row) => row.revenue,
		aggregate: 'sum',
		aggregateCell: ({ value }) => `$${value}`,
	},
	{
		// A weighted ratio across two fields: the custom form needs row access,
		// not one column's values.
		id: 'perUnit',
		title: '$/unit',
		cell: (row) => (row.revenue / row.units).toFixed(2),
		aggregate: (rows: Sale[]) => {
			const revenue = rows.reduce((sum, row) => sum + row.revenue, 0)

			const units = rows.reduce((sum, row) => sum + row.units, 0)

			return units === 0 ? '' : `$${(revenue / units).toFixed(2)}`
		},
	},
]

const getKey = (row: Sale) => row.id

function rowByText(text: string): HTMLElement | null {
	return screen.getByText(text).closest('tr')
}

/**
 * Renders the sales grouped by region, with a total row under each group. It
 * gives the first group total and a step that collapses the West group.
 */
function renderTotaled() {
	const user = setupUser()

	const { container } = renderUI(
		<Grid
			columns={columns}
			rows={sales}
			getKey={getKey}
			groupBy={{ value: 'region' }}
			groupTotalRow
		/>,
	)

	return {
		container,
		groupTotal: () => container.querySelector<HTMLElement>('[data-total-row="group"]'),
		collapseWest: () =>
			user.click(screen.getByRole('button', { name: /^West \(/, expanded: true })),
	}
}

describe('grid aggregation core', () => {
	it('reduces the built-in functions over a column, skipping non-numeric entries', () => {
		const rows = [{ n: 10 }, { n: 20 }, { n: 'x' }, { n: 30 }]

		const col = (name: SumName): GridColumn<{ n: unknown }> => ({
			id: 'n',
			value: (row) => row.n,
			aggregate: name,
		})

		type SumName = 'sum' | 'avg' | 'min' | 'max' | 'count'

		expect(aggregateColumn(col('sum'), rows)).toBe(60)

		expect(aggregateColumn(col('avg'), rows)).toBe(20)

		expect(aggregateColumn(col('min'), rows)).toBe(10)

		expect(aggregateColumn(col('max'), rows)).toBe(30)

		// count counts rows, not parseable values.
		expect(aggregateColumn(col('count'), rows)).toBe(4)
	})

	it('parses money, comma-grouped, and percent strings the way sort does', () => {
		const rows = [{ n: '$1,234' }, { n: '45%' }, { n: '(10)' }, { n: '   ' }]

		const col = (name: 'sum' | 'min' | 'max'): GridColumn<{ n: unknown }> => ({
			id: 'n',
			value: (row) => row.n,
			aggregate: name,
		})

		// $1,234 + 45 + (accounting negative) -10, whitespace-only cell dropped, not 0.
		expect(aggregateColumn(col('sum'), rows)).toBe(1269)

		expect(aggregateColumn(col('min'), rows)).toBe(-10)

		expect(aggregateColumn(col('max'), rows)).toBe(1234)
	})

	it('reduces min/max over a large set without overflowing the call stack', () => {
		const rows = Array.from({ length: 200_000 }, (_, i) => ({ n: i }))

		const col: GridColumn<{ n: unknown }> = { id: 'n', value: (row) => row.n, aggregate: 'max' }

		expect(aggregateColumn(col, rows)).toBe(199_999)
	})

	it('yields null for an all-non-numeric set rather than a fabricated zero', () => {
		const col: GridColumn<{ n: unknown }> = { id: 'n', value: (row) => row.n, aggregate: 'sum' }

		expect(aggregateColumn(col, [{ n: 'a' }, { n: null }])).toBeNull()

		expect(formatAggregate(null)).toBe('')
	})

	it('writes a default aggregate in the locale it is given', () => {
		expect(formatAggregate(1234.5, 'de-DE')).toBe('1.234,5')
	})

	it('hands the rows themselves to a custom function', () => {
		const col: GridColumn<Sale> = {
			id: 'perUnit',
			aggregate: (rows) => rows.length * 2,
		}

		expect(aggregateColumn(col, sales)).toBe(8)
	})

	it('detects aggregation and places the label span before the first aggregated column', () => {
		expect(hasAggregation(columns)).toBe(true)

		expect(hasAggregation([{ id: 'region' }])).toBe(false)

		// region (index 0) has no aggregate, units (index 1) does → label spans the 1 leading column.
		expect(aggregateLabelSpan(columns, null)).toBe(1)

		// A leading aggregated column still leaves one cell for the label.
		expect(aggregateLabelSpan([{ id: 'a', aggregate: 'sum' }, { id: 'b' }], null)).toBe(1)
	})

	it('ends the label span at a frozen boundary', () => {
		const label: GridColumn<Sale>[] = [
			{ id: 'a' },
			{ id: 'b' },
			{ id: 'c' },
			{ id: 'd', aggregate: 'sum' },
		]

		expect(aggregateLabelSpan(label, null)).toBe(3)

		// Two frozen columns lead: the label covers them and stops before `c`.
		expect(aggregateLabelSpan(label, stubPinning({ a: 'left', b: 'left' }))).toBe(2)

		expect(aggregateLabelSpan(label, stubPinning({ a: 'left' }))).toBe(1)

		// A frozen column that the label does not reach leaves the span as it was.
		expect(aggregateLabelSpan(label, stubPinning({ d: 'right' }))).toBe(3)
	})
})

describe('pinnedSpanProps', () => {
	const pinning = stubPinning(
		{ a: 'left', b: 'left', y: 'right', z: 'right' },
		{ b: true, y: true },
	)

	it('sticks a left run at its first column and faces the scroll with its last', () => {
		const chrome = pinnedSpanProps(pinning, [{ id: 'a' }, { id: 'b' }])

		expect(chrome.pin).toBe('a')

		expect(chrome.style).toEqual({ insetInlineStart: 0 })

		expect(chrome.className).toContain('sticky')

		// `b` is the boundary of the left group, so the run carries its edge rule.
		expect(chrome.className).toContain('after:end-0')
	})

	it('sticks a right run at its last column and faces the scroll with its first', () => {
		const chrome = pinnedSpanProps(pinning, [{ id: 'y' }, { id: 'z' }])

		expect(chrome.pin).toBe('z')

		expect(chrome.style).toEqual({ insetInlineEnd: 0 })

		expect(chrome.className).toContain('after:start-0')
	})

	it('gives no chrome to a run that scrolls in part', () => {
		expect(pinnedSpanProps(pinning, [{ id: 'b' }, { id: 'c' }])).toEqual({
			className: '',
			style: undefined,
			pin: undefined,
		})

		expect(pinnedSpanProps(null, [{ id: 'a' }]).pin).toBeUndefined()
	})
})

/**
 * A {@link GridColumnPinning} over a fixed map of frozen sides. Each frozen
 * column sits at offset 0, and `boundary` marks the boundary columns.
 */
function stubPinning(
	sides: Record<string, 'left' | 'right'>,
	boundary: Record<string, boolean> = {},
): GridColumnPinning {
	const column = (id: string | number) => {
		const side = sides[String(id)]

		return side ? { side, offset: 0, boundary: boundary[String(id)] ?? false } : undefined
	}

	return { column, offset: (id) => (column(id) ? 0 : undefined) }
}

describe('cachedAggregate', () => {
	it('computes each aggregate one time for each row array and column', () => {
		const calls: number[][] = []

		const col: GridColumn<Sale> = {
			id: 'units',
			aggregate: (rows) => {
				calls.push(rows.map((row) => row.id))

				return rows.length
			},
		}

		const rows = sales.slice()

		expect(cachedAggregate(col, rows)).toBe(4)

		expect(cachedAggregate(col, rows)).toBe(4)

		expect(calls).toHaveLength(1)

		// A new row array, such as the rows of a new filter, computes again.
		expect(cachedAggregate(col, rows.slice(1))).toBe(3)

		expect(calls).toHaveLength(2)
	})

	it('keeps each column apart, and caches an empty result', () => {
		const rows = sales.slice()

		const sum: GridColumn<Sale> = { id: 'units', value: (row) => row.units, aggregate: 'sum' }

		const max: GridColumn<Sale> = { id: 'units', value: (row) => row.units, aggregate: 'max' }

		expect(cachedAggregate(sum, rows)).toBe(aggregateColumn(sum, rows))

		expect(cachedAggregate(max, rows)).toBe(aggregateColumn(max, rows))

		expect(cachedAggregate(sum, [])).toBeNull()
	})
})

describe('Grid aggregation rendering', () => {
	it('renders aggregates on each group header through the column formatter', () => {
		renderUI(<Grid columns={columns} rows={sales} getKey={getKey} groupBy={{ value: 'region' }} />)

		const west = rowByText('West (2)')

		expect(west).not.toBeNull()

		// West units 10+30=40, revenue $100+$300=$400 via aggregateCell, $/unit 400/40=$10.00.
		expect(west?.textContent).toContain('40')

		expect(west?.textContent).toContain('$400')

		expect(west?.textContent).toContain('$10.00')

		const east = rowByText('East (2)')

		// East revenue $260+$540=$800, units 60, $/unit 800/60=$13.33.
		expect(east?.textContent).toContain('$800')

		expect(east?.textContent).toContain('$13.33')
	})

	it('appends a per-group total row under each group when groupTotalRow is set', () => {
		const { container } = renderTotaled()

		const totals = container.querySelectorAll('[data-total-row="group"]')

		expect(totals).toHaveLength(2)

		// Each carries its group's figures beside a "Total" label.
		expect([...totals].some((row) => row.textContent?.includes('Total'))).toBe(true)

		expect([...totals].some((row) => row.textContent?.includes('40'))).toBe(true)
	})

	it('shows the figures of a totaled group on the header only while it is collapsed', async () => {
		const { groupTotal, collapseWest } = renderTotaled()

		const header = () => rowByText('West (2)')

		// Expanded: the total row carries the figures, and the header keeps empty cells.
		expect(groupTotal()?.textContent).toContain('$400')

		expect(header()?.textContent).not.toContain('$400')

		expect(header()?.querySelector('[data-grid-col="revenue"]')).not.toBeNull()

		await collapseWest()

		// Collapsed: the figures move up to the header.
		expect(header()?.textContent).toContain('$400')
	})

	it('appends one grand-total row over the whole set, grouped or flat', () => {
		const grouped = renderUI(
			<Grid
				columns={columns}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				grandTotalRow
			/>,
		)

		const grandGrouped = grouped.container.querySelector('[data-total-row="grand"]')

		// Every row: units 100, revenue $1200 (via aggregateCell), $/unit 1200/100 = $12.00.
		expect(grandGrouped?.textContent).toContain('100')

		expect(grandGrouped?.textContent).toContain('$1200')

		expect(grandGrouped?.textContent).toContain('$12.00')

		const flat = renderUI(<Grid columns={columns} rows={sales} getKey={getKey} grandTotalRow />)

		// Works with no grouping too.
		expect(flat.container.querySelector('[data-total-row="grand"]')?.textContent).toContain('$1200')
	})

	// Each total reads with the "Total" label as its row header.
	it('makes the grand-total label a row header', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={sales} getKey={getKey} grandTotalRow />,
		)

		const label = container.querySelector('[data-total-row="grand"] > :first-child')

		expect(label?.tagName).toBe('TH')

		expect(label).toHaveAttribute('scope', 'row')

		expect(label).toHaveTextContent('Total')

		// The label keeps the weight of the figures, not the bold of a column header.
		expect(label).toHaveClass('font-medium')

		expect(label).not.toHaveClass('font-bold')
	})

	// The label takes the cell of the first column, so its figure follows the label.
	it('shows the figure of a first column that aggregates after the label', async () => {
		const user = setupUser()

		const [region, units, ...rest] = columns as [GridColumn<Sale>, GridColumn<Sale>]

		const { container } = renderUI(
			<Grid
				columns={[units, region, ...rest]}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				groupTotalRow
				grandTotalRow
			/>,
		)

		const label = (row: Element | null | undefined) => row?.firstElementChild?.textContent

		expect(label(container.querySelector('[data-total-row="grand"]'))).toBe('Total 100')

		expect(label(container.querySelector('[data-total-row="group"]'))).toBe('Total 40')

		// An open group shows the figure on its total row, and a closed one on its header.
		expect(label(rowByText('West (2)'))).toBe('West (2)')

		await user.click(screen.getByRole('button', { name: /West/ }))

		expect(label(rowByText('West (2)'))).toBe('West (2) 40')
	})

	it('recomputes the grand total when the rows change', () => {
		const view = renderUI(<Grid columns={columns} rows={sales} getKey={getKey} grandTotalRow />)

		const grand = () => view.container.querySelector('[data-total-row="grand"]')?.textContent

		expect(grand()).toContain('$1200')

		// West alone: revenue 100 + 300. The row keeps its place while the set
		// under it changes, so it must read the new rows, not the rows it first saw.
		view.rerender(
			<Grid
				columns={columns}
				rows={sales.filter((sale) => sale.region === 'West')}
				getKey={getKey}
				grandTotalRow
			/>,
		)

		expect(grand()).toContain('$400')
	})

	it('renders no total rows without an aggregating column', () => {
		const plain: GridColumn<Sale>[] = [
			{ id: 'region', cell: (row) => row.region, value: (row) => row.region },
			{ id: 'units', cell: (row) => String(row.units), value: (row) => row.units },
		]

		const { container } = renderUI(
			<Grid
				columns={plain}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				groupTotalRow
				grandTotalRow
			/>,
		)

		expect(container.querySelector('[data-total-row]')).toBeNull()
	})

	// A frozen column's figure sticks under its header, as its data cells do.
	it('sticks the aggregate and total cells of a frozen column', () => {
		const pinned: GridColumn<Sale>[] = [
			{ id: 'id', title: 'ID', cell: (row) => String(row.id), pinned: 'left' },
			{ id: 'region', title: 'Region', cell: (row) => row.region, value: (row) => row.region },
			{ id: 'units', title: 'Units', value: (row) => row.units, aggregate: 'sum' },
			{
				id: 'revenue',
				title: 'Revenue',
				value: (row) => row.revenue,
				aggregate: 'sum',
				pinned: 'right',
			},
		]

		const { container } = renderUI(
			<Grid
				columns={pinned}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				groupTotalRow
				grandTotalRow
			/>,
		)

		const rows = [
			rowByText('West (2)'),
			container.querySelector<HTMLElement>('[data-total-row="group"]'),
			container.querySelector<HTMLElement>('[data-total-row="grand"]'),
		]

		for (const row of rows) {
			const label = row?.firstElementChild as HTMLElement | null

			// The label span ends at the frozen boundary: it covers `id` alone and sticks with it.
			expect(label).toHaveAttribute('data-grid-pin', 'id')

			expect(label).not.toHaveAttribute('colspan', '2')

			expect(label?.className).toContain('sticky')

			expect(label?.style.insetInlineStart).toBe('0px')

			const region = row?.querySelector<HTMLElement>('[data-grid-col="region"]')

			expect(region).not.toHaveAttribute('data-grid-pin')

			const revenue = row?.querySelector<HTMLElement>('[data-grid-col="revenue"]')

			expect(revenue).toHaveAttribute('data-grid-pin', 'revenue')

			expect(revenue?.className).toContain('sticky')

			expect(revenue?.style.insetInlineEnd).toBe('0px')

			expect(row?.querySelector('[data-grid-col="units"]')).not.toHaveAttribute('data-grid-pin')
		}
	})

	it('collapses a group total with its group', async () => {
		const { groupTotal, collapseWest } = renderTotaled()

		expect(groupTotal()).not.toHaveAttribute('aria-hidden')

		await collapseWest()

		// The West total collapses out of the accessibility tree with its leaves.
		expect(groupTotal()).toHaveAttribute('aria-hidden', 'true')
	})
})
