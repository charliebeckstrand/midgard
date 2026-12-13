import api from 'virtual:docs/api/modules/chart'
import {
	ApiTable,
	Example,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
	PageTabs,
} from '../../../kit/index.ts'
import AxisPriority from './axis-priority.tsx'
import Callouts from './callouts.tsx'
import Cells from './cells.tsx'
import ContextMenuItems from './context-menu-items.tsx'
import { legendPlacements } from './data.ts'
import LegendPlacement from './legend-placement.tsx'
import NegativeValues from './negative-values.tsx'
import ChartPlayground from './playground.tsx'
import ReferenceLines from './reference-lines.tsx'
import SelectACategory from './select-a-category.tsx'
import TitleAndSubtitle from './title-and-subtitle.tsx'
import TooltipTrigger from './tooltip-trigger.tsx'
import Track from './track.tsx'
import ValuesInBars from './values-in-bars.tsx'

const TABS = [
	'Bar',
	'Line',
	'Area',
	'Pie',
	'Donut',
	'Seat',
	'Combo',
	'Scatter',
	'Bubble',
	'Heatmap',
	'Choropleth',
]

export default function ChartPage() {
	return (
		<>
			<FrameDefaults box="ratio">
				<PageTabs tabs={TABS}>
					<ExamplePlayground of={ChartPlayground} api={api} omit={['animate']} />
					<Example of={NegativeValues} />
					<Example of={ReferenceLines} />
					<Example of={Track} />
					<Example of={Callouts} />
					<Example of={Cells} />
					<Example of={ValuesInBars} />
					<Example of={AxisPriority} />
					<Example
						of={LegendPlacement}
						controls={{ placement: { label: 'Legend', start: 'right', options: legendPlacements } }}
					/>
					<ExampleState of={ChartPlayground} state="animate" />
					<Example of={TooltipTrigger} />
					<Example of={TitleAndSubtitle} />
					<Example of={SelectACategory} />
					<Example of={ContextMenuItems} />
				</PageTabs>
			</FrameDefaults>
			<ApiTable api={api} />
		</>
	)
}
