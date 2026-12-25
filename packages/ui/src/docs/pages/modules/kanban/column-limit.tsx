import { useState } from 'react'
import { Badge } from 'ui/badge'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from 'ui/modules/kanban'
import { useIntl } from 'ui/primitives/intl'
import { Text } from 'ui/text'
import type { Load } from './loads.ts'
import { columns as initialColumns } from './loads.ts'

/** The most loads that a column holds. A column with no limit is not in it. */
const limits: Partial<Record<string, number>> = { 'in-transit': 2 }

export default function ColumnLimit() {
	const { formatNumber } = useIntl()

	const [columns, setColumns] = useState(initialColumns)

	return (
		<Kanban
			columns={columns}
			getKey={(load: Load) => load.id}
			onReorder={setColumns}
			canMove={(_load, { to }) => to.items.length < (limits[to.id] ?? Number.POSITIVE_INFINITY)}
			aria-label="Load board with a limit"
		>
			{columns.map((column) => (
				<KanbanColumn key={column.id} value={column.id}>
					<KanbanColumnHeader>
						<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						<Badge variant="outline" size="md" className="tabular-nums">
							{limits[column.id]
								? `${column.items.length} / ${limits[column.id]}`
								: column.items.length}
						</Badge>
					</KanbanColumnHeader>
					<KanbanColumnBody empty="No loads">
						{column.items.map((load) => (
							<KanbanCard key={load.id} value={load.id}>
								<KanbanCardHandle />
								<Text className="font-medium">{load.code}</Text>
								<Text tone="muted" className="line-clamp-2">
									{load.customer}
								</Text>
								<Text tone="muted" size="xs">
									{formatNumber(load.weight, { style: 'unit', unit: 'pound' })}
								</Text>
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}
