import type {
	DashboardLayoutItem,
	DashboardSpecTile,
	DashboardWidgetRegistry,
} from 'ui/modules/dashboard'
import {
	Dashboard,
	DashboardTile,
	DashboardTiles,
	DashboardWidgetProvider,
} from 'ui/modules/dashboard'
import type { KpiProps } from './widgets.tsx'
import { Kpi } from './widgets.tsx'

const layout: DashboardLayoutItem[] = [
	{ id: 'revenue', x: 0, y: 0, w: 12, h: 20 },
	{ id: 'forecast', x: 12, y: 0, w: 12, h: 20 },
]

// No widget claims the kind of this saved tile, such as a kind that a newer
// version of the app added. The tile names the kind in place of its content.
const tiles: DashboardSpecTile[] = [
	{ id: 'forecast', widget: 'forecast', title: 'Revenue forecast' },
]

// The registry has no widget for the kind "forecast".
const widgets: DashboardWidgetRegistry['widgets'] = {}

// A widget that throws while `fail` holds. The tile then shows its error state
// with a Retry button, and the rest of the board keeps working.
function FailingKpi({ fail, ...props }: KpiProps & { fail: boolean }) {
	if (fail) throw new Error('The revenue service did not answer.')

	return <Kpi {...props} />
}

export default function TileErrors({ fail }: { fail: boolean }) {
	return (
		<DashboardWidgetProvider widgets={widgets}>
			<Dashboard aria-label="Revenue dashboard" layout={{ defaultValue: layout }}>
				<DashboardTile id="revenue" title="Monthly revenue" minWidth={260} fitContent>
					<FailingKpi value="revenue" fail={fail} />
				</DashboardTile>
				<DashboardTiles tiles={tiles} />
			</Dashboard>
		</DashboardWidgetProvider>
	)
}
