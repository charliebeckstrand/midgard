import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionSkeleton,
	AccordionTrigger,
} from '../../../components/accordion'
import { Audio } from '../../../components/audio'
import { Avatar, AvatarGroup, AvatarSkeleton } from '../../../components/avatar'
import {
	Badge,
	BadgeRemovable,
	BadgeRemovableGroup,
	BadgeSkeleton,
} from '../../../components/badge'
import type { CodeBlockProps } from '../../../components/code'
import { Code, CodeBlock, primeCodeBlock } from '../../../components/code'
import {
	Collapse,
	CollapseIndicator,
	CollapsePanel,
	CollapseTrigger,
} from '../../../components/collapse'
import { DateTime } from '../../../components/date-time'
import {
	DescriptionDetails,
	DescriptionList,
	DescriptionListSkeleton,
	DescriptionTerm,
} from '../../../components/description-list'
import { Field, Label } from '../../../components/fieldset'
import { Highlight, HighlightSpeech, HighlightText } from '../../../components/highlight'
import { Icon } from '../../../components/icon'
import { Kbd } from '../../../components/kbd'
import { List, ListDescription, ListItem, ListLabel, ListSkeleton } from '../../../components/list'
import { Listbox, ListboxLabel, ListboxOption } from '../../../components/listbox'
import { Odometer } from '../../../components/odometer'
import { ResizableGroup, ResizableHandle, ResizablePanel } from '../../../components/resizable'
import { Segment, SegmentControl, SegmentItem, SegmentSkeleton } from '../../../components/segment'
import { Sparkline, SparklineSkeleton } from '../../../components/sparkline'
import {
	Stat,
	StatDeltaSkeleton,
	StatDescriptionSkeleton,
	StatLabel,
	StatLabelSkeleton,
	StatSkeleton,
	StatValue,
	StatValueSkeleton,
} from '../../../components/stat'
import { StatusDot } from '../../../components/status'
import { Swatch } from '../../../components/swatch'
import {
	Table,
	TableBody,
	TableCell,
	TableEmpty,
	TableHead,
	TableHeader,
	TableLoading,
	TableRow,
} from '../../../components/table'
import { Text } from '../../../components/text'
import { TimeAgo } from '../../../components/time-ago'
import {
	Timeline,
	TimelineDescription,
	TimelineItem,
	TimelineSkeleton,
	TimelineTimestamp,
	TimelineTitle,
} from '../../../components/timeline'
import { Tree, TreeItem, TreeSkeleton } from '../../../components/tree'
import type { ChartSeries } from '../../../modules/chart'
import {
	AreaChart,
	BarChart,
	BubbleChart,
	ChoroplethChart,
	ComboChart,
	DonutChart,
	HeatmapChart,
	LineChart,
	PieChart,
	ScatterChart,
	SeatChart,
} from '../../../modules/chart'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { MapPlat, MapPoint, MapRoute } from '../../../modules/map'
import { bySlot, noop } from '../../helpers'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../../helpers/map-geography'
import type { Case } from './types'

type Person = { id: number; name: string; email: string }

type Quarter = { quarter: string; revenue: number; costs: number }

const chartRows: Quarter[] = [
	{ quarter: 'Q1', revenue: 40, costs: 24 },
	{ quarter: 'Q2', revenue: 80, costs: 31 },
	{ quarter: 'Q3', revenue: 65, costs: 28 },
]

const chartSeries: ChartSeries<Quarter>[] = [
	{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
	{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
]

/** The stops of a delivery round, for the charts that plot one value against another. */
const stopRows = [
	{ distance: 2, dwell: 6, weight: 12 },
	{ distance: 5, dwell: 9, weight: 30 },
	{ distance: 9, dwell: 4, weight: 18 },
]

/** The orders of each day and hour, for the heatmap. */
const activityRows = [
	{ day: 'Mon', hour: '9', orders: 1 },
	{ day: 'Mon', hour: '10', orders: 4 },
	{ day: 'Tue', hour: '9', orders: 5 },
	{ day: 'Tue', hour: '10', orders: 2 },
]

/** The customers of each region of the test geography, for the choropleth. */
const regionRows = [
	{ region: 'A', customers: 12 },
	{ region: 'B', customers: 40 },
	{ region: 'C', customers: 25 },
]

/** The two ends of the color scale of the heatmap and the choropleth. */
const colorRange: [string, string] = ['#eff6ff', '#1d4ed8']

const dataTableRows: Person[] = [
	{ id: 1, name: 'Wade Cooper', email: 'wade@example.com' },
	{ id: 2, name: 'Arlene McCoy', email: 'arlene@example.com' },
]

const dataTableColumns: GridColumn<Person>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name, sortable: true },
	{ id: 'email', title: 'Email', cell: (row) => row.email },
]

const listTasks = [
	{ id: 'a', label: 'Design the API' },
	{ id: 'b', label: 'Write the tests' },
]

const blockCode = 'pnpm install'

/** A speech that does not start, so no word lights. */
const highlightSpeech = new HighlightSpeech()

/**
 * A `CodeBlock` whose highlight is in the cache before it renders, so the first
 * render paints the highlighted markup. Without it, the highlight lands after
 * the render, while a gate reads the block. The markup has the form of the
 * default theme of Shiki. The render fills the cache again each time, because
 * another suite can evict the entry.
 */
function PrimedCodeBlock(props: Omit<CodeBlockProps, 'code'>) {
	primeCodeBlock({
		code: blockCode,
		lang: 'bash',
		html: `<pre class="shiki github-dark-default" style="background-color:#0d1117;color:#e6edf3" tabindex="-1"><code><span class="line"><span>${blockCode}</span></span></code></pre>`,
		bg: '#0d1117',
		type: 'dark',
	})

	return <CodeBlock code={blockCode} lang="bash" {...props} />
}

/** Data display: badges, status, disclosures, trees, and tabular data. */
export const dataDisplayCases: readonly Case[] = [
	{
		name: 'badge',
		element: <Badge key="b">New</Badge>,
		skeleton: [{ element: <BadgeSkeleton />, absentSlot: 'badge' }],
		link: [{ render: (href) => <Badge href={href}>Tag</Badge>, slot: 'badge' }],
	},
	{
		// Status indicator paired with a visible text label.
		name: 'status',
		element: (
			<span key="sd">
				<StatusDot status="active" /> Active
			</span>
		),
		passthrough: [{ render: (props) => <StatusDot {...props} />, slot: 'status-dot' }],
	},
	{
		// Disclosure pattern: each trigger is a button that controls its panel via
		// aria-expanded/aria-controls; one item open by default.
		name: 'accordion',
		element: (
			<Accordion key="ac" defaultValue="shipping">
				<AccordionItem value="shipping">
					<AccordionTrigger>Shipping</AccordionTrigger>
					<AccordionPanel>Orders ship within one business day.</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="returns">
					<AccordionTrigger>Returns</AccordionTrigger>
					<AccordionPanel>Unworn items can be returned within 30 days.</AccordionPanel>
				</AccordionItem>
			</Accordion>
		), // Two collapsed headers of a label line and an indicator square.
		skeleton: [
			{ element: <AccordionSkeleton items={2} />, absentSlot: 'accordion-item', placeholders: 4 },
		],
		passthrough: [
			{
				render: (props) => (
					<Accordion>
						<AccordionItem {...props} value="shipping">
							<AccordionTrigger>Shipping</AccordionTrigger>
						</AccordionItem>
					</Accordion>
				),
				slot: 'accordion-item',
			},
		],
		disclosure: [
			{
				component: 'Accordion',
				render: ({ open, disabled }) => (
					<Accordion defaultValue={open ? 'shipping' : null}>
						<AccordionItem value="shipping" disabled={disabled}>
							<AccordionTrigger>Shipping</AccordionTrigger>
							<AccordionPanel>Orders ship within one business day.</AccordionPanel>
						</AccordionItem>
					</Accordion>
				),
				parts: ['accordion-item', 'accordion-trigger', 'accordion-panel'],
				controls: {
					trigger: 'accordion-trigger',
					panel: (root) => bySlot(root, 'accordion-panel'),
				},
				disabledParts: ['accordion-item', 'accordion-trigger'],
			},
		],
	},
	{
		// Single-select segmented control (radiogroup); the group carries an
		// accessible name and one item is selected.
		name: 'segment',
		element: (
			<Segment key="sg" defaultValue="list" aria-label="View">
				<SegmentControl aria-label="View">
					<SegmentItem value="list">List</SegmentItem>
					<SegmentItem value="grid">Grid</SegmentItem>
				</SegmentControl>
			</Segment>
		),
		skeleton: [{ element: <SegmentSkeleton />, absentSlot: 'tab-list' }],
	},
	{
		// role=tree with nested role=group; each item exposes its label and
		// expanded state. The open branch owns its group through aria-owns.
		name: 'tree',
		element: (
			<Tree key="tr" aria-label="File tree">
				<TreeItem label="Documents" defaultOpen>
					<TreeItem label="report.pdf" />
					<TreeItem label="budget.xlsx" />
				</TreeItem>
				<TreeItem label="Photos">
					<TreeItem label="vacation.jpg" />
				</TreeItem>
			</Tree>
		),
		skeleton: [{ element: <TreeSkeleton rows={3} />, absentSlot: 'tree-item', placeholders: 6 }],
		disclosure: [
			{
				component: 'TreeItem',
				render: ({ open }) => (
					<Tree aria-label="File tree">
						<TreeItem label="Documents" defaultOpen={open}>
							<TreeItem label="report.pdf" />
						</TreeItem>
					</Tree>
				),
				parts: ['tree-item-content', 'tree-group'],
			},
		],
	},
	{
		// Closed listbox: the trigger is a button named by its Field Label; the
		// option popover only mounts when opened.
		name: 'listbox in field',
		element: (
			<Field key="lb">
				<Label>Status</Label>
				<Listbox<string>
					nullable
					displayValue={(value: string) => value}
					placeholder="Select status"
				>
					<ListboxOption value="active">
						<ListboxLabel>Active</ListboxLabel>
					</ListboxOption>
					<ListboxOption value="paused">
						<ListboxLabel>Paused</ListboxLabel>
					</ListboxOption>
				</Listbox>
			</Field>
		),
	},
	{
		// Data grid with a sortable column header (aria-sort) and keyed rows.
		name: 'data table',
		element: (
			<Grid key="dt" columns={dataTableColumns} rows={dataTableRows} getKey={(row) => row.id} />
		),
	},
	{
		// Static semantic table: thead/tbody with column headers.
		name: 'table',
		element: (
			<Table key="tbl">
				<TableHead>
					<TableRow>
						<TableHeader>Name</TableHeader>
						<TableHeader>Email</TableHeader>
					</TableRow>
				</TableHead>
				<TableBody>
					{dataTableRows.map((row) => (
						<TableRow key={row.id}>
							<TableCell>{row.name}</TableCell>
							<TableCell>{row.email}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		),
	},
	{
		// The empty state of a table: one cell across every column holds the alert.
		name: 'table empty',
		element: (
			<Table key="tbl-empty">
				<TableHead>
					<TableRow>
						<TableHeader>Name</TableHeader>
						<TableHeader>Email</TableHeader>
					</TableRow>
				</TableHead>
				<TableEmpty columns={2} />
			</Table>
		),
		passthrough: [
			{
				render: (props) => (
					<table>
						<TableEmpty columns={1} {...props} />
					</table>
				),
				slot: 'table-body',
			},
		],
	},
	{
		// The loading state of a table: a busy body of placeholder cells.
		name: 'table loading',
		element: (
			<Table key="tbl-loading">
				<TableHead>
					<TableRow>
						<TableHeader>Name</TableHeader>
						<TableHeader>Email</TableHeader>
					</TableRow>
				</TableHead>
				<TableLoading columns={2} />
			</Table>
		),
		passthrough: [
			{
				render: (props) => (
					<table>
						<TableLoading columns={1} {...props} />
					</table>
				),
				slot: 'table-body',
			},
		],
	},
	{
		// Named list of items; the set is labeled and not sortable here.
		name: 'list',
		element: (
			<List key="ls" items={listTasks} aria-label="Tasks">
				{(task) => (
					<ListItem>
						<ListLabel>{task.label}</ListLabel>
					</ListItem>
				)}
			</List>
		),
		skeleton: [{ element: <ListSkeleton items={2} />, absentSlot: 'list-item', placeholders: 2 }],
	},
	{
		// A list that reorders: each row has its drag handle, and the menu that moves
		// it with one pointer and no drag (WCAG 2.2 SC 2.5.7).
		name: 'list (reorderable)',
		element: (
			<List
				key="lsr"
				items={listTasks}
				getKey={(task) => task.id}
				onReorder={noop}
				aria-label="Sorted tasks"
			>
				{(task) => (
					<ListItem>
						<ListLabel>{task.label}</ListLabel>
					</ListItem>
				)}
			</List>
		),
	},
	{
		// The `solid` variant, whose rows sit on `omote.bg.tint` rather than the page
		// surface, carrying both muted inks that ground is the hard case for (WCAG
		// 1.4.3): the `ListDescription`, and the content column's own muted treatment,
		// which an `href` row takes. The `list` case above renders the default
		// `separated` variant with a label only, so it exercises neither.
		name: 'list (solid, described interactive rows)',
		element: (
			<List key="lss" items={listTasks} aria-label="Described tasks" variant="solid">
				{(task) => (
					<ListItem href={`#${task.id}`}>
						<ListLabel>{task.label}</ListLabel>
						<ListDescription>Due next week</ListDescription>
					</ListItem>
				)}
			</List>
		),
		skeleton: [
			{
				element: <ListSkeleton items={2} variant="solid" description />,
				absentSlot: 'list-item',
				placeholders: 4,
			},
		],
	},
	{
		// Description list: term/details pairs in a <dl>.
		name: 'description list',
		element: (
			<DescriptionList key="dl">
				<DescriptionTerm>Name</DescriptionTerm>
				<DescriptionDetails>Wade Cooper</DescriptionDetails>
				<DescriptionTerm>Email</DescriptionTerm>
				<DescriptionDetails>wade@example.com</DescriptionDetails>
			</DescriptionList>
		),
		passthrough: [
			{ render: (props) => <DescriptionList {...props}>content</DescriptionList>, slot: 'dl' },
			{ render: (props) => <DescriptionTerm {...props}>Term</DescriptionTerm>, slot: 'dl-term' },
			{
				render: (props) => <DescriptionDetails {...props}>Value</DescriptionDetails>,
				slot: 'dl-details',
			},
		],
		skeleton: [
			{ element: <DescriptionListSkeleton rows={2} />, absentSlot: 'dl-term', placeholders: 4 },
		],
	},
	{
		name: 'timeline',
		element: (
			<Timeline key="tl">
				<TimelineItem>
					<TimelineTimestamp>Jan 2026</TimelineTimestamp>
					<TimelineTitle>Project kicked off</TimelineTitle>
					<TimelineDescription>Initial planning and team assembly.</TimelineDescription>
				</TimelineItem>
				<TimelineItem status="info">
					<TimelineTimestamp>Feb 2026</TimelineTimestamp>
					<TimelineTitle>Design completed</TimelineTitle>
				</TimelineItem>
				<TimelineItem marker={<Avatar initials="WC" alt="Wade Cooper" />}>
					<TimelineTitle>Beta released</TimelineTitle>
				</TimelineItem>
			</Timeline>
		),
		skeleton: [
			{ element: <TimelineSkeleton items={2} />, absentSlot: 'timeline-item', placeholders: 6 },
		],
	},
	{
		name: 'stat',
		element: (
			<Stat key="st">
				<StatLabel>Monthly recurring revenue</StatLabel>
				<StatValue>$12,345</StatValue>
			</Stat>
		),
		passthrough: [{ render: (props) => <Stat {...props}>content</Stat>, slot: 'stat' }],
		skeleton: [
			{ element: <StatLabelSkeleton />, absentSlot: 'stat-label' },
			{ element: <StatValueSkeleton size="lg" />, absentSlot: 'stat-value' },
			{ element: <StatDeltaSkeleton />, absentSlot: 'stat-delta' },
			{ element: <StatDescriptionSkeleton />, absentSlot: 'stat-description' },
			{ element: <StatSkeleton delta description />, absentSlot: 'stat', placeholders: 4 },
		],
	},
	{
		// Trend chart exposed as role="img" with a summarizing accessible name.
		name: 'sparkline',
		element: (
			<Sparkline key="sp" data={[3, 5, 4, 8, 7, 11]} aria-label="Revenue, up over 6 periods" />
		),
		skeleton: [{ element: <SparklineSkeleton />, absentSlot: 'sparkline' }],
		density: [
			{
				render: (size) => <Sparkline data={[1, 2, 3]} size={size} aria-label="Trend" />,
				slot: 'sparkline',
			},
		],
	},
	{
		// Charts: a role="img" plot with legend and a hidden data table beside it.
		name: 'bar chart',
		element: (
			<BarChart
				key="bc"
				aria-label="Revenue by quarter"
				data={chartRows}
				series={chartSeries}
				width={360}
			/>
		),
	},
	{
		name: 'line chart',
		element: (
			<LineChart
				key="lc"
				aria-label="Revenue trend by quarter"
				data={chartRows}
				series={chartSeries}
				width={360}
				points
			/>
		),
	},
	{
		name: 'area chart',
		element: (
			<AreaChart
				key="ac"
				aria-label="Revenue and costs by quarter, stacked"
				data={chartRows}
				series={chartSeries}
				width={360}
				stacked
			/>
		),
	},
	{
		name: 'pie chart',
		element: (
			<PieChart
				key="pc"
				aria-label="Revenue share by quarter"
				data={chartRows}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={240}
				height={160}
			/>
		),
	},
	{
		// The interactive side panel: a toolbar of toggle buttons with live
		// shares, beside the role="img" plot.
		name: 'pie chart with side panel',
		element: (
			<PieChart
				key="pp"
				aria-label="Revenue share by quarter"
				data={chartRows}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={240}
				height={160}
				legend="right"
			/>
		),
	},
	{
		// Ring variant of the pie: same role="img" plot and hidden table, with a
		// total named in the hole.
		name: 'donut chart',
		element: (
			<DonutChart
				key="dc"
				aria-label="Revenue share by quarter"
				data={chartRows}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={240}
				height={160}
			>
				<Stat>
					<StatLabel>Total</StatLabel>
					<StatValue>$185</StatValue>
				</Stat>
			</DonutChart>
		),
	},
	{
		// A hemicycle of seats: the plot is an image named by its label, the
		// legend is a key with no switches, and the hole holds a stat.
		name: 'seat chart',
		element: (
			<SeatChart
				key="sc"
				aria-label="Senate seats"
				groups={[
					{ seats: 47, color: 'blue', label: 'Democrats' },
					{ seats: 6, color: 'zinc', label: 'Not called', hollow: true },
					{ seats: 47, color: 'red', label: 'Republicans' },
				]}
				majority={51}
				width={320}
				height={200}
			>
				<Stat>
					<StatLabel>To win</StatLabel>
					<StatValue>51</StatValue>
				</Stat>
			</SeatChart>
		),
	},
	{
		name: 'combo chart',
		element: (
			<ComboChart
				key="cc"
				aria-label="Revenue and costs by quarter"
				data={chartRows}
				series={[
					{ type: 'bar', xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
					{ type: 'line', xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
				]}
				width={360}
			/>
		),
	},
	{
		// One series of points over two value axes: the plot is an image, and the
		// hidden data table holds each point.
		name: 'scatter chart',
		element: (
			<ScatterChart
				key="scc"
				aria-label="Dwell time by stop distance"
				data={stopRows}
				series={[{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell' }]}
				width={360}
			/>
		),
	},
	{
		// The scatter with a third value as the size of each point.
		name: 'bubble chart',
		element: (
			<BubbleChart
				key="buc"
				aria-label="Dwell time by stop distance and weight"
				data={stopRows}
				series={[
					{
						xKey: 'distance',
						yKey: 'dwell',
						sizeKey: 'weight',
						sizeName: 'Weight',
						yName: 'Dwell',
					},
				]}
				width={360}
			/>
		),
	},
	{
		// A grid of cells shaded by a value, with a range legend and the table.
		name: 'heatmap chart',
		element: (
			<HeatmapChart
				key="hmc"
				aria-label="Orders by weekday and hour"
				data={activityRows}
				series={[
					{ xKey: 'hour', yKey: 'day', colorKey: 'orders', colorRange, colorName: 'Orders' },
				]}
				width={360}
			/>
		),
	},
	{
		// A map whose regions take the color of a value, with a range legend and
		// the table of the regions.
		name: 'choropleth chart',
		element: (
			<ChoroplethChart
				key="chc"
				aria-label="Customers by region"
				geography={FIXTURE_GEOJSON}
				legend="range"
				data={regionRows}
				series={[
					{ regionKey: 'region', valueKey: 'customers', colorRange, colorName: 'Customers' },
				]}
				width={360}
			/>
		),
	},
	{
		// Geography map: a role="img" plot with the merged legend toolbar and a
		// hidden region×category table beside it; overlays add their own entries.
		name: 'map',
		element: (
			<MapPlat
				key="mp"
				aria-label="Delivery map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={400}
			>
				<MapRoute
					label="Line haul"
					stops={[
						[2, 2],
						[28, 8],
					]}
					detail="312 mi"
				/>

				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>
		),
	},
	{
		// The same plot holding a set: two regions and two marks. Each picked row
		// of the hidden table says "selected" in its name, because `aria-current`
		// marks one item of a set and a set can hold many rows.
		name: 'map (selection)',
		element: (
			<MapPlat
				key="ms"
				aria-label="Delivery map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={400}
				onRegionClick={() => {}}
				selectedRegions={['A', 'B']}
				selectedOverlays={[{ id: 'haul' }, { id: 'depot' }]}
			>
				<MapRoute
					id="haul"
					label="Line haul"
					stops={[
						[2, 2],
						[28, 8],
					]}
					detail="312 mi"
				/>

				<MapPoint id="depot" label="Depot" at={[15, 5]} />
			</MapPlat>
		),
	},
	{
		// The same plot with the zoom on and the readout off. The gestures are the
		// pointer's, so the scale has to stay reachable from the one tab stop the
		// zoom earns, and from the zoom buttons beside the plot. Nothing under the
		// aria-hidden SVG may become focusable with it.
		name: 'map (zoom)',
		element: (
			<MapPlat
				key="mz"
				aria-label="Delivery map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={400}
				tooltip={false}
				zoom
			/>
		),
	},
	{
		name: 'avatar',
		element: <Avatar key="av" initials="WC" alt="Wade Cooper" />,
		skeleton: [{ element: <AvatarSkeleton size="md" />, absentSlot: 'avatar' }],
	},
	{
		// A named group of avatars, as a row of people on a project.
		name: 'avatar group',
		element: (
			<AvatarGroup key="avg" role="group" aria-label="Project members">
				<Avatar initials="WC" alt="Wade Cooper" />
				<Avatar initials="AM" alt="Arlene McCoy" />
			</AvatarGroup>
		),
		passthrough: [
			{
				render: (props) => (
					<AvatarGroup {...props}>
						<Avatar initials="WC" alt="Wade Cooper" />
					</AvatarGroup>
				),
				slot: 'avatar-group',
			},
		],
	},
	{
		// A labeled swatch is an image with a name; an unlabeled one is decoration.
		name: 'swatch',
		element: <Swatch key="sw" color="blue" label="Revenue" />,
		passthrough: [{ render: (props) => <Swatch {...props} label="Revenue" />, slot: 'swatch' }],
	},
	{
		name: 'kbd',
		element: <Kbd key="kb">K</Kbd>,
		passthrough: [{ render: (props) => <Kbd {...props}>K</Kbd>, slot: 'kbd' }],
	},
	{
		name: 'code',
		element: <Code key="cd">pnpm install</Code>,
		passthrough: [{ render: (props) => <Code {...props}>x</Code>, slot: 'code' }],
	},
	{
		// A block of code in a named scroll region, with its copy button.
		name: 'code block',
		element: <PrimedCodeBlock key="cb" />,
		passthrough: [{ render: (props) => <PrimedCodeBlock {...props} />, slot: 'code-block' }],
	},
	{
		// The numbers and the text on a band must read on the canvas of the block.
		name: 'code block with line numbers and a marked line',
		element: <PrimedCodeBlock key="cbl" lineNumbers markedLines={[1]} />,
	},
	{
		// A mark fills the space behind its text with its own ink at 15%. That fill
		// lowers the contrast of the ink. Muted and intent text clear 4.5:1 on the
		// page by a small margin only, so a mark in that text falls below 4.5:1
		// (WCAG 1.4.3). A mark on a solid fill is in `browser/mark-ink.test.tsx`.
		name: 'marks in text',
		element: (
			<div key="mk">
				<Text tone="muted">
					Press <Kbd>⌘K</Kbd> or run <Code>init</Code>.
				</Text>
				<Text tone="error">
					Failed with <Code>EACCES</Code>.
				</Text>
			</div>
		),
	},
	{
		// Animated number; renders the current value as readable text.
		name: 'odometer',
		element: <Odometer key="od" value={1234} />,
		passthrough: [{ render: (props) => <Odometer value={0} {...props} />, slot: 'odometer' }],
	},
	{
		// Relative timestamp rendered into a <time> with a machine-readable datetime.
		name: 'time ago',
		element: <TimeAgo key="ta" value={new Date('2026-01-01T00:00:00Z')} />,
	},
	{
		// An absolute date in a <time> with a machine-readable datetime.
		name: 'date time',
		element: <DateTime key="dtm" value={new Date('2026-01-01T00:00:00Z')} />,
		passthrough: [
			{
				render: (props) => <DateTime value={new Date('2026-01-01T00:00:00Z')} {...props} />,
				slot: 'date-time',
			},
		],
	},
	{
		// Disclosure: the trigger button controls its panel via aria-expanded/
		// aria-controls; opened on mount.
		name: 'collapse',
		element: (
			<Collapse key="cl" defaultOpen>
				<CollapseTrigger>Hide details</CollapseTrigger>
				<CollapsePanel>The panel body content.</CollapsePanel>
			</Collapse>
		),
		disclosure: [
			{
				component: 'Collapse',
				render: ({ open }) => (
					<Collapse defaultOpen={open}>
						<CollapseTrigger>Details</CollapseTrigger>
						<CollapsePanel>The panel body content.</CollapsePanel>
					</Collapse>
				),
				parts: ['collapse', 'collapse-trigger', 'collapse-panel'],
				controls: { trigger: 'collapse-trigger', panel: (root) => bySlot(root, 'collapse-panel') },
			},
		],
	},
	{
		// The chevron of a trigger is decorative: the trigger name stays the text,
		// and the state is `aria-expanded`.
		name: 'collapse indicator',
		element: (
			<Collapse key="ci">
				<CollapseTrigger>
					Details
					<CollapseIndicator />
				</CollapseTrigger>
				<CollapsePanel>The panel body content.</CollapsePanel>
			</Collapse>
		),
	},
	{
		// A list of removable chips: each chip is a list item, and each remove
		// button names its chip.
		name: 'badge removable group',
		element: (
			<BadgeRemovableGroup key="brg" aria-label="Filters">
				<BadgeRemovable role="listitem" label="Open" onRemove={noop} />
				<BadgeRemovable role="listitem" label="Assigned to me" onRemove={noop} />
			</BadgeRemovableGroup>
		),
	},
	{
		// Resizable split: each handle is a focusable role=separator with aria-valuenow.
		name: 'resizable',
		element: (
			<div key="rz" style={{ height: 80 }}>
				<ResizableGroup>
					<ResizablePanel defaultSize={50} minSize={20}>
						Left
					</ResizablePanel>
					<ResizableHandle />
					<ResizablePanel defaultSize={50} minSize={20}>
						Right
					</ResizablePanel>
				</ResizableGroup>
			</div>
		),
	},
	{
		// Labeled icon: role=img with an accessible name (decorative icons stay
		// aria-hidden and need no case).
		name: 'icon',
		element: <Icon key="ic" icon={<svg />} label="Information" />,
	},
	{
		// A player with no audio yet: a named group with the Play toggle, and a
		// read-only seek bar that gives its time as text.
		name: 'audio',
		element: <Audio key="au" />,
	},
	{
		// Read-along text: each word is in a span of its own, and the text keeps its
		// contrast and its one reading.
		name: 'highlight',
		element: (
			<Highlight key="hl" speech={highlightSpeech}>
				<Text>
					<HighlightText text="A hungry fox saw some grapes on a high vine." />
				</Text>
			</Highlight>
		),
	},
]
