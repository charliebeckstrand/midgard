import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { useMemo } from 'react'
import { Icon } from 'ui/icon'
import { BarChart, ChartHeaderActions, DonutChart, LineChart } from 'ui/modules/chart'
import type { DashboardScope } from 'ui/modules/dashboard'
import { useDashboardRows, useDashboardScope } from 'ui/modules/dashboard'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { useIntl } from 'ui/primitives/intl'
import { Stat, StatDelta, StatDescription, StatValue } from 'ui/stat'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { PointerHint } from '../../../kit/pointer-hint.tsx'
import type { Sale } from './data.ts'
import { products, sales, sumBy } from './data.ts'

// Revenue is an amount in whole dollars.
const dollars = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const

/** The hint names the gesture of the pointer that the device has. A tap on a touch screen selects. */
export function FilterHint({ mark }: { mark: 'bar' | 'slice' }) {
	return mark === 'bar' ? (
		<PointerHint
			mouseText="Click a bar to filter the other tiles"
			touchText="Tap a bar to filter the other tiles"
		/>
	) : (
		<PointerHint
			mouseText="Click a slice to filter the other tiles"
			touchText="Tap a slice to filter the other tiles"
		/>
	)
}

export type RevenueBarsProps = { by: 'region' | 'product' }

// Each chart widget draws its chart with one function. Its `Actions` component
// gives the same chart to `ChartHeaderActions`, which draws the buttons of the
// chart in the header row of the tile. The buttons thus read the same data, and
// a chart with no rows draws no View data button.

function revenueBarsChart(
	by: RevenueBarsProps['by'],
	rows: readonly Sale[],
	scope: DashboardScope,
) {
	return (
		<BarChart
			aria-label={by === 'region' ? 'Revenue by region' : 'Revenue by product'}
			data={sumBy(rows, by, 'revenue')}
			series={[{ xKey: 'key', yKey: 'total', yName: 'Revenue' }]}
			selectedCategories={scope.selected(by)}
			onCategoryClick={(value) => scope.select(by, value)}
		/>
	)
}

export function RevenueBars({ by }: RevenueBarsProps) {
	return revenueBarsChart(by, useDashboardRows(sales), useDashboardScope())
}

export function RevenueBarsActions({ by }: RevenueBarsProps) {
	return (
		<ChartHeaderActions
			chart={revenueBarsChart(by, useDashboardRows(sales), useDashboardScope())}
		/>
	)
}

function productMixChart(rows: readonly Sale[], scope: DashboardScope) {
	return (
		<DonutChart
			aria-label="Revenue by product"
			data={sumBy(rows, 'product', 'revenue')}
			legend="right"
			series={[{ xKey: 'key', yKey: 'total', yName: 'Revenue' }]}
			categories={products}
			selectedCategories={scope.selected('product')}
			onCategoryClick={(product) => scope.select('product', product)}
		/>
	)
}

export function ProductMix() {
	return productMixChart(useDashboardRows(sales), useDashboardScope())
}

export function ProductMixActions() {
	return (
		<ChartHeaderActions chart={productMixChart(useDashboardRows(sales), useDashboardScope())} />
	)
}

// A stat tile takes the height of its content on a narrow board (`fitContent`).
// The trend is a wide chart under the value. Its ratio gives its height from
// the width of the tile in the flow. In a tile of fixed height, the chart takes
// the room that the value leaves. It grows into the room (`flex-1`), or it
// shrinks into the room (`min-h-0`). Thus the same markup fills a tile of fixed height and sets the
// height of a tile in the flow.
const stat = { root: 'size-full', ratio: '3/1', trend: 'min-h-0 flex-1' } as const

export function Units() {
	const { formatNumber } = useIntl()

	const rows = useDashboardRows(sales)

	const units = rows.reduce((sum, row) => sum + row.units, 0)

	const data = sumBy(rows, 'month', 'units')

	return (
		<Stack gap="sm" className={stat.root}>
			<Stat className="h-auto">
				<Flex align="baseline" gap="sm" wrap>
					<StatValue size="sm">{formatNumber(units)}</StatValue>
					<StatDescription>in {data.length} months</StatDescription>
				</Flex>
			</Stat>
			{unitsChart(rows)}
		</Stack>
	)
}

function unitsChart(rows: readonly Sale[]) {
	return (
		<BarChart
			aria-label="Units sold by month"
			data={sumBy(rows, 'month', 'units')}
			series={[{ xKey: 'key', yKey: 'total', yName: 'Units' }]}
			aspectRatio={stat.ratio}
			className={stat.trend}
		/>
	)
}

export function UnitsActions() {
	return <ChartHeaderActions chart={unitsChart(useDashboardRows(sales))} />
}

// A drag across the months filters the other tiles to them. A click filters to
// one month, and a second click clears it.
function trendChart(rows: readonly Sale[], scope: DashboardScope) {
	return (
		<LineChart
			aria-label="Revenue by month"
			data={sumBy(rows, 'month', 'revenue')}
			series={[{ xKey: 'key', yKey: 'total', yName: 'Revenue' }]}
			selectedCategories={scope.selected('month')}
			onCategoryRangeSelect={(months) => scope.select('month', months)}
			onCategoryClick={(month) => scope.select('month', month)}
		/>
	)
}

export function Trend() {
	return trendChart(useDashboardRows(sales), useDashboardScope())
}

export function TrendActions() {
	return <ChartHeaderActions chart={trendChart(useDashboardRows(sales), useDashboardScope())} />
}

export type KpiProps = { value: 'revenue' | 'units' }

const arrows = { up: <ArrowUp />, down: <ArrowDown />, neutral: <ArrowRight /> } as const

function kpiChart(value: KpiProps['value'], rows: readonly Sale[]) {
	return (
		<LineChart
			aria-label={value === 'units' ? 'Units by month' : 'Revenue by month'}
			data={sumBy(rows, 'month', value)}
			series={[{ xKey: 'key', yKey: 'total', yName: value === 'units' ? 'Units' : 'Revenue' }]}
			aspectRatio={stat.ratio}
			className={stat.trend}
		/>
	)
}

export function KpiActions({ value }: KpiProps) {
	return <ChartHeaderActions chart={kpiChart(value, useDashboardRows(sales))} />
}

export function Kpi({ value }: KpiProps) {
	const { formatNumber } = useIntl()

	const rows = useDashboardRows(sales)

	const data = sumBy(rows, 'month', value)

	const latest = data.at(-1)

	const prev = data.at(-2)

	const change = latest && prev?.total ? (latest.total - prev.total) / prev.total : 0

	const fall = change < 0 ? 'down' : 'neutral'

	const trend = change > 0 ? 'up' : fall

	const total = latest ? formatNumber(latest.total, value === 'revenue' ? dollars : undefined) : '–'

	// A change shows its sign, and no sign when it is zero.
	const percent = formatNumber(change, {
		style: 'percent',
		signDisplay: 'exceptZero',
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	})

	return (
		<Stack gap="sm" className={stat.root}>
			<Stat className="h-auto">
				<Flex align="baseline" gap="sm" wrap>
					<StatValue size="sm">{total}</StatValue>
					<StatDelta trend={trend}>
						<Icon icon={arrows[trend]} size="xs" />
						{percent} vs {prev?.key ?? 'last month'}
					</StatDelta>
				</Flex>
			</Stat>
			{kpiChart(value, rows)}
		</Stack>
	)
}

// The grid fills the tile and shows pages of 10 rows under a sticky header. On a
// wide board, the page scrolls in the tile. On a narrow board, the tile grows to hold it.
export function Orders() {
	const { formatNumber } = useIntl()

	const columns = useMemo<GridColumn<Sale>[]>(
		() => [
			{ id: 'month', title: 'Month', cell: (row) => row.month },
			{ id: 'region', title: 'Region', cell: (row) => row.region },
			{ id: 'product', title: 'Product', cell: (row) => row.product },
			{ id: 'units', title: 'Units', cell: (row) => row.units },
			{ id: 'revenue', title: 'Revenue', cell: (row) => formatNumber(row.revenue, dollars) },
		],
		[formatNumber],
	)

	return (
		<Grid
			columns={columns}
			rows={useDashboardRows(sales)}
			getKey={(row) => row.id}
			header={{ position: 'sticky' }}
			maxHeight="fill"
		/>
	)
}
