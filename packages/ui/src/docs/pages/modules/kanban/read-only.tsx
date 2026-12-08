import { Badge } from 'ui/badge'
import {
	Kanban,
	KanbanCard,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from 'ui/modules/kanban'
import { Text } from 'ui/text'
import type { Load } from './loads.ts'
import { columns } from './loads.ts'

export default function ReadOnly() {
	return (
		<Kanban columns={columns} getKey={(load: Load) => load.id} aria-label="Load board">
			{columns.map((column) => (
				<KanbanColumn key={column.id} value={column.id}>
					<KanbanColumnHeader>
						<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						<Badge variant="outline" size="md" className="tabular-nums">
							{column.items.length}
						</Badge>
					</KanbanColumnHeader>
					<KanbanColumnBody empty="No loads">
						{column.items.map((load) => (
							<KanbanCard key={load.id} value={load.id}>
								<Text className="font-medium">{load.code}</Text>
								<Text tone="muted" className="line-clamp-2">
									{load.customer}
								</Text>
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}
