import { useCallback, useMemo, useState } from 'react'
import { Badge } from 'ui/badge'
import { Button } from 'ui/button'
import type { DashboardLayoutItem, DashboardSelection } from 'ui/modules/dashboard'
import { Dashboard, DashboardTile } from 'ui/modules/dashboard'
import type { QueryGroup } from 'ui/modules/query'
import { QueryBuilder, QuerySummary } from 'ui/modules/query'
import { Flex } from 'ui/structure/flex'
import { Spacer } from 'ui/structure/spacer'
import { Stack } from 'ui/structure/stack'
import { fields } from './data.ts'
import {
	FilterHint,
	Kpi,
	KpiActions,
	Orders,
	ProductMix,
	ProductMixActions,
	RevenueBars,
	RevenueBarsActions,
	Trend,
	TrendActions,
	Units,
	UnitsActions,
} from './widgets.tsx'

const layout: DashboardLayoutItem[] = [
	{ id: 'units-trend', x: 0, y: 0, w: 8, h: 20 },
	{ id: 'revenue-trend', x: 8, y: 0, w: 8, h: 20 },
	{ id: 'units', x: 16, y: 0, w: 8, h: 20 },
	{ id: 'regions', x: 0, y: 20, w: 12 },
	{ id: 'mix', x: 12, y: 20, w: 12 },
	{ id: 'trend', x: 0, y: 47, w: 24, h: 40 },
	{ id: 'orders', x: 0, y: 87, w: 24, h: 44 },
]

// A selection names a field, so its badge shows the label of that field.
const getLabel = (name: string) => fields.find((field) => field.name === name)?.label ?? name

const startFilter: QueryGroup = {
	id: 'filter',
	type: 'group',
	children: [{ id: 'revenue', type: 'rule', field: 'revenue', operator: 'gte', value: 200 }],
}

/**
 * The tiles of the board. The hints tell how to filter with a chart, and the
 * charts do not respond in edit mode, so the tiles show the hints only at rest.
 */
function buildTiles(editing: boolean) {
	return (
		<>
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
				fitContent
				expandable
				title="Product mix"
				hint={editing ? undefined : <FilterHint mark="slice" />}
				ratio={16 / 9}
				widgetActions={<ProductMixActions />}
			>
				<ProductMix />
			</DashboardTile>
			<DashboardTile
				id="units"
				title="Units sold"
				minWidth={260}
				fitContent
				widgetActions={<UnitsActions />}
			>
				<Units />
			</DashboardTile>
			<DashboardTile
				id="units-trend"
				expandable
				title="Monthly units"
				minWidth={260}
				fitContent
				widgetActions={<KpiActions value="units" />}
			>
				<Kpi value="units" />
			</DashboardTile>
			<DashboardTile
				id="revenue-trend"
				expandable
				title="Monthly revenue"
				minWidth={260}
				fitContent
				widgetActions={<KpiActions value="revenue" />}
			>
				<Kpi value="revenue" />
			</DashboardTile>
			<DashboardTile
				id="trend"
				expandable
				title="Revenue by month"
				actions={
					<Badge color="green" variant="soft">
						Live
					</Badge>
				}
				widgetActions={<TrendActions />}
			>
				<Trend />
			</DashboardTile>
			<DashboardTile id="orders" expandable title="Orders" minWidth={480}>
				<Orders />
			</DashboardTile>
		</>
	)
}

export default function Query() {
	const [editing, setEditing] = useState(false)

	// The tiles take only the edit state, so a change of the example, such as the
	// re-pack that hides the edit control, does not render the tiles again.
	const tiles = useMemo(() => buildTiles(editing), [editing])

	// A narrow board shows a re-pack, and edit mode stops there. The edit control then hides.
	const [projected, setProjected] = useState(false)

	const project = useCallback((next: boolean) => {
		setProjected(next)

		if (next) setEditing(false)
	}, [])

	const [filter, setFilter] = useState<QueryGroup>(startFilter)

	const [selection, setSelection] = useState<DashboardSelection[]>([])

	return (
		<Stack gap="md">
			<QueryBuilder fields={fields} value={filter} onValueChange={setFilter} />
			<Flex gap="sm" align="center" wrap>
				<QuerySummary value={filter} fields={fields} />
				{selection.map((item) => (
					<Badge key={`${item.source}:${item.field}`}>
						{getLabel(item.field)}: {item.values.join(', ')}
					</Badge>
				))}
				<Spacer />
				{selection.length > 0 && (
					<Button variant="plain" onClick={() => setSelection([])}>
						Clear selection
					</Button>
				)}
				<Button
					color={editing ? 'zinc' : 'blue'}
					hidden={projected}
					onClick={() => setEditing((prev) => !prev)}
				>
					{editing ? 'Done' : 'Edit layout'}
				</Button>
			</Flex>
			<Dashboard
				aria-label="Filtered sales dashboard"
				editing={editing}
				onProjectedChange={project}
				layout={{ defaultValue: layout }}
				filter={{ value: filter, onValueChange: setFilter }}
				selection={{ value: selection, onValueChange: setSelection }}
			>
				{tiles}
			</Dashboard>
		</Stack>
	)
}
