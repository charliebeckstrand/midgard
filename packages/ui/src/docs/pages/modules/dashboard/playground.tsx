import { ChartHeaderActionsFallback } from 'ui/modules/chart'
import {
	Dashboard,
	type DashboardLayoutItem,
	type DashboardProps,
	DashboardTile,
} from 'ui/modules/dashboard'
import { FilterHint, Kpi, ProductMix, RevenueBars, Units } from './widgets.tsx'

const layout: DashboardLayoutItem[] = [
	{ id: 'revenue', x: 0, y: 0, w: 8, h: 20 },
	{ id: 'units', x: 8, y: 0, w: 8, h: 20 },
	{ id: 'sold', x: 16, y: 0, w: 8, h: 20 },
	{ id: 'regions', x: 0, y: 20, w: 12 },
	{ id: 'mix', x: 12, y: 20, w: 12 },
]

export default function DashboardPlayground(props: DashboardProps) {
	return (
		<Dashboard {...props} aria-label="Sales dashboard" layout={{ defaultValue: layout }}>
			<DashboardTile
				id="revenue"
				expandable
				title="Monthly revenue"
				minWidth={260}
				fitContent
				headerActionsFallback={<ChartHeaderActionsFallback chart={<Kpi value="revenue" />} />}
			>
				<Kpi value="revenue" />
			</DashboardTile>
			<DashboardTile
				id="units"
				expandable
				title="Monthly units"
				minWidth={260}
				fitContent
				headerActionsFallback={<ChartHeaderActionsFallback chart={<Kpi value="units" />} />}
			>
				<Kpi value="units" />
			</DashboardTile>
			<DashboardTile
				id="sold"
				title="Units sold"
				minWidth={260}
				fitContent
				headerActionsFallback={<ChartHeaderActionsFallback chart={<Units />} />}
			>
				<Units />
			</DashboardTile>
			<DashboardTile
				id="regions"
				expandable
				title="Revenue by region"
				description={<FilterHint mark="bar" />}
				ratio={16 / 9}
				headerActionsFallback={<ChartHeaderActionsFallback chart={<RevenueBars by="region" />} />}
			>
				<RevenueBars by="region" />
			</DashboardTile>
			<DashboardTile
				id="mix"
				expandable
				title="Product mix"
				description={<FilterHint mark="slice" />}
				ratio={16 / 9}
				headerActionsFallback={<ChartHeaderActionsFallback chart={<ProductMix />} />}
			>
				<ProductMix />
			</DashboardTile>
		</Dashboard>
	)
}
