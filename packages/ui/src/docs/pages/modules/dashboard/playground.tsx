import type { DashboardLayoutItem, DashboardProps } from 'ui/modules/dashboard'
import { Dashboard, DashboardTile } from 'ui/modules/dashboard'
import {
	FilterHint,
	Kpi,
	KpiActions,
	ProductMix,
	ProductMixActions,
	RevenueBars,
	RevenueBarsActions,
	Units,
	UnitsActions,
} from './widgets.tsx'

const layout: DashboardLayoutItem[] = [
	{ id: 'revenue', x: 0, y: 0, w: 8, h: 20 },
	{ id: 'units', x: 8, y: 0, w: 8, h: 20 },
	{ id: 'sold', x: 16, y: 0, w: 8, h: 20 },
	{ id: 'regions', x: 0, y: 20, w: 12 },
	{ id: 'mix', x: 12, y: 20, w: 12 },
]

export default function DashboardPlayground({ editing = false }: Pick<DashboardProps, 'editing'>) {
	return (
		<Dashboard aria-label="Sales dashboard" editing={editing} layout={{ defaultValue: layout }}>
			<DashboardTile
				id="revenue"
				expandable
				title="Monthly revenue"
				minWidth={260}
				fitContent
				widgetActions={<KpiActions value="revenue" />}
			>
				<Kpi value="revenue" />
			</DashboardTile>
			<DashboardTile
				id="units"
				expandable
				title="Monthly units"
				minWidth={260}
				fitContent
				widgetActions={<KpiActions value="units" />}
			>
				<Kpi value="units" />
			</DashboardTile>
			<DashboardTile
				id="sold"
				title="Units sold"
				minWidth={260}
				fitContent
				widgetActions={<UnitsActions />}
			>
				<Units />
			</DashboardTile>
			<DashboardTile
				id="regions"
				expandable
				title="Revenue by region"
				hint={editing ? undefined : <FilterHint mark="bar" />}
				ratio={16 / 9}
				widgetActions={<RevenueBarsActions by="region" />}
			>
				<RevenueBars by="region" />
			</DashboardTile>
			<DashboardTile
				id="mix"
				expandable
				title="Product mix"
				hint={editing ? undefined : <FilterHint mark="slice" />}
				ratio={16 / 9}
				widgetActions={<ProductMixActions />}
			>
				<ProductMix />
			</DashboardTile>
		</Dashboard>
	)
}
