import { ColumnPicker } from '../../../components/column-picker'
import { Label } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import { JsonTree } from '../../../components/json-tree'
import { PivotTable } from '../../../components/pivot-table'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { FormFilters, FormFiltersField, FormFiltersSkeleton } from '../../../modules/form'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanCardMenu,
	KanbanCardSkeleton,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from '../../../modules/kanban'
import type { QueryField } from '../../../modules/query'
import { QueryBuilder, QueryChips, createGroup } from '../../../modules/query'
import { noop } from '../../helpers'
import { gridCases } from './grids'
import type { Case } from './types'

const jsonSample = {
	id: 42,
	name: 'Ada Lovelace',
	active: true,
	tags: ['engineer', 'mathematician'],
	address: { city: 'London', zip: 'WC2N' },
}

/** Two tiles side by side. */
const dashboardLayout: DashboardLayoutItem[] = [
	{ id: 'revenue', x: 0, y: 0, w: 12, h: 10 },
	{ id: 'orders', x: 12, y: 0, w: 12, h: 10 },
]

type PickerNode = { id: string; label: string; children?: PickerNode[] }

const pickerTree: PickerNode[] = [
	{
		id: 'acme',
		label: 'Acme Foods',
		children: [
			{ id: 'acme-east', label: 'East', children: [{ id: 'acme-east-1', label: 'Boston' }] },
			{ id: 'acme-west', label: 'West', children: [] },
		],
	},
	{ id: 'cedar', label: 'Cedar Supply', children: [] },
]

const pickerLevels = [{ label: 'Companies' }, { label: 'Divisions' }, { label: 'Accounts' }]

const queryFields: QueryField[] = [
	{ name: 'title', label: 'Title', type: 'text' },
	{ name: 'count', label: 'Count', type: 'number' },
]

type Load = { id: string; code: string; customer: string }

const kanbanColumns = [
	{
		id: 'booked',
		title: 'Booked',
		items: [{ id: 'l-1', code: 'LD-1', customer: 'Acme Freight' }] as Load[],
	},
	{
		id: 'assigned',
		title: 'Assigned',
		items: [{ id: 'l-2', code: 'LD-2', customer: 'Globex' }] as Load[],
	},
]

type LaneRow = { lane: string; period: string; loads: number }

const pivotRows: LaneRow[] = [
	{ lane: 'West', period: 'Q1', loads: 12 },
	{ lane: 'West', period: 'Q2', loads: 9 },
	{ lane: 'East', period: 'Q1', loads: 7 },
]

type GridRow = { id: number; name: string; email: string }

const gridRows: GridRow[] = [
	{ id: 1, name: 'Wade Cooper', email: 'wade@example.com' },
	{ id: 2, name: 'Arlene McCoy', email: 'arlene@example.com' },
]

const gridColumns: GridColumn<GridRow>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'email', title: 'Email', field: 'email', cell: (row) => row.email },
]

// No field and no slot, so this column can never edit.
const cellScopedColumns: GridColumn<GridRow>[] = [
	...gridColumns,
	{ id: 'id', title: 'ID', cell: (row) => String(row.id) },
]

/** Complex, interactive data surfaces: trees, grids, boards, and query UIs. */
export const dataComplexCases: readonly Case[] = [
	{
		// Cascade of columns with a checkbox for each row and an open button for each
		// parent. The path opens to the accounts, so the last column shows a leaf row,
		// whose label names its checkbox. The first division is checked, so the open
		// company is mixed.
		name: 'column picker',
		element: (
			<ColumnPicker<PickerNode>
				key="cp"
				aria-label="Account access"
				items={pickerTree}
				levels={pickerLevels}
				getKey={(node) => node.id}
				getLabel={(node) => node.label}
				getChildren={(node) => node.children}
				getState={(node) => {
					if (node.id === 'acme') return 'indeterminate'

					return node.id.startsWith('acme-east') ? 'checked' : 'unchecked'
				}}
				onToggle={noop}
				onToggleMany={noop}
				defaultPath={['acme', 'acme-east']}
			/>
		),
	},
	{
		// role=tree of expandable nodes; expanded two levels deep.
		name: 'json tree',
		element: <JsonTree key="jt" data={jsonSample} defaultExpandDepth={2} />,
	},
	{
		// Nested group / rule editor; renders an empty root group with its controls.
		name: 'query builder',
		element: <QueryBuilder key="qb" fields={queryFields} />,
		formField: [
			{
				// The builder registers its root fieldset, so the focus goes to the first
				// part of the builder: the Add trigger of an empty query.
				render: ({ name }) => (
					<>
						<Label as="span">Filters</Label>
						<QueryBuilder name={name} fields={queryFields} />
					</>
				),
				defaultValue: undefined,
			},
		],
		touchOnBlur: [
			{
				render: (props) => <QueryBuilder {...props} fields={queryFields} />,
				defaultValue: undefined,
				slot: 'query-builder',
			},
		],
	},
	{
		// The editor with reorder on: a drag grip and a move menu beside each of the
		// two rules. The menu moves a rule with one pointer and no drag (WCAG 2.2 SC 2.5.7).
		name: 'query builder reorder',
		element: (
			<QueryBuilder
				key="qbr"
				fields={queryFields}
				defaultValue={createGroup('and', [
					{ id: 'o1', type: 'rule', field: 'title', operator: 'contains', value: 'plan' },
					{ id: 'o2', type: 'rule', combinator: 'or', field: 'count', operator: 'gt', value: 3 },
				])}
				reorder
			/>
		),
	},
	{
		// Filter bar: a named toolbar of chip remove buttons and an AND/OR switch.
		name: 'query chips',
		element: (
			<QueryChips
				key="qc"
				fields={queryFields}
				defaultValue={createGroup('and', [
					{ id: 'c1', type: 'rule', field: 'title', operator: 'contains', value: 'plan' },
					{ id: 'c2', type: 'rule', combinator: 'or', field: 'count', operator: 'gt', value: 3 },
				])}
			/>
		),
	},
	{
		// Read-only board: each column and card is labeled; no reorder handlers.
		name: 'kanban',
		element: (
			<Kanban key="kb" columns={kanbanColumns} getKey={(load: Load) => load.id} aria-label="Loads">
				{kanbanColumns.map((column) => (
					<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
						<KanbanColumnHeader>
							<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						</KanbanColumnHeader>
						<KanbanColumnBody>
							{column.items.map((load) => (
								<KanbanCard key={load.id} value={load.id} aria-label={load.code}>
									<span>{load.code}</span>
									<span>{load.customer}</span>
								</KanbanCard>
							))}
						</KanbanColumnBody>
					</KanbanColumn>
				))}
			</Kanban>
		),
		skeleton: [
			{
				// The skeleton is an `<li>`, so a list holds it, as the body of a column does.
				element: (
					<ul>
						<KanbanCardSkeleton />
					</ul>
				),
				absentSlot: 'kanban-card',
				placeholders: 2,
			},
		],
	},
	{
		// A board that reorders: each card has its drag handle, and the menu that
		// moves it with one pointer and no drag (WCAG 2.2 SC 2.5.7).
		name: 'kanban (reorderable)',
		element: (
			<Kanban
				key="kb-reorder"
				columns={kanbanColumns}
				getKey={(load: Load) => load.id}
				onReorder={noop}
				aria-label="Loads"
			>
				{kanbanColumns.map((column) => (
					<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
						<KanbanColumnHeader>
							<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						</KanbanColumnHeader>
						<KanbanColumnBody>
							{column.items.map((load) => (
								<KanbanCard key={load.id} value={load.id} aria-label={load.code}>
									<KanbanCardHandle />
									<span>{load.customer}</span>
									<KanbanCardMenu />
								</KanbanCard>
							))}
						</KanbanColumnBody>
					</KanbanColumn>
				))}
			</Kanban>
		),
	},
	{
		// A named board of titled tiles, read only.
		name: 'dashboard',
		element: (
			<Dashboard key="db" aria-label="Sales" layout={{ defaultValue: dashboardLayout }}>
				<DashboardTile id="revenue" title="Revenue" description="This quarter">
					<span>$12,400</span>
				</DashboardTile>
				<DashboardTile id="orders" title="Orders">
					<span>320</span>
				</DashboardTile>
			</Dashboard>
		),
		passthrough: [
			{
				render: (props) => (
					<Dashboard aria-label="Sales" {...props}>
						<DashboardTile id="revenue" title="Revenue">
							<span>$12,400</span>
						</DashboardTile>
					</Dashboard>
				),
				slot: 'dashboard',
			},
		],
	},
	{
		// A board in edit mode: each tile has its drag handle, its resize handles,
		// and the menu that moves it with one pointer and no drag (WCAG 2.2 SC 2.5.7).
		name: 'dashboard (editing)',
		element: (
			<Dashboard
				key="db-edit"
				aria-label="Sales"
				editing
				layout={{ defaultValue: dashboardLayout }}
			>
				<DashboardTile id="revenue" title="Revenue">
					<span>$12,400</span>
				</DashboardTile>
				<DashboardTile id="orders" title="Orders">
					<span>320</span>
				</DashboardTile>
			</Dashboard>
		),
	},
	{
		// Pivot of rows into a row × column matrix with an aggregated value.
		name: 'pivot table',
		element: (
			<PivotTable
				key="pt"
				rows={pivotRows}
				keys={{ row: 'lane', column: 'period', value: 'loads' }}
				rowHeader="Lane"
			/>
		),
	},
	{
		// Editable data grid with column headers and keyed rows.
		name: 'editable grid',
		element: (
			<Grid
				key="eg"
				columns={gridColumns}
				rows={gridRows}
				getKey={(row) => row.id}
				editable={{ rows: new Set([1]), onCommit: noop }}
			/>
		),
	},
	{
		// Cell-scoped editable grid with a session open: one editor in a narrowed
		// row, beside a display-only column that reads as read-only.
		name: 'editable grid, cell scope',
		element: (
			<Grid
				key="egc"
				columns={cellScopedColumns}
				rows={gridRows}
				getKey={(row) => row.id}
				editable={{
					session: 'managed',
					scope: 'cell',
					defaultCell: { rowKey: 1, columnId: 'name' },
					onCommit: noop,
				}}
			/>
		),
	},
	// The grid modes that change the role, the row count, or the row indices.
	...gridCases,
	{
		// Filter bar: FormFiltersField owns the control context; Label names the
		// Input directly (no Field wrapper) and the value binds through the slot.
		name: 'filters',
		element: (
			<FormFilters key="fl" aria-label="Filters" defaultValue={{ search: undefined }}>
				<FormFiltersField name="search">
					<Label>Search</Label>
					<Input placeholder="Search" />
				</FormFiltersField>
			</FormFilters>
		),
		skeleton: [
			{ element: <FormFiltersSkeleton />, absentSlot: 'field', placeholders: 3 },
			{
				element: <FormFiltersSkeleton layout="rail" fields={2} />,
				absentSlot: 'field',
				placeholders: 2,
			},
		],
	},
]
