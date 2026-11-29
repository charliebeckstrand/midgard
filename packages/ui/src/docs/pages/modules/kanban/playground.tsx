import { useState } from 'react'
import { Badge } from 'ui/badge'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanCardMenu,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
	type KanbanProps,
} from 'ui/modules/kanban'
import { useIntl } from 'ui/primitives/intl'
import { Text } from 'ui/text'
import { type Column, columns as initialColumns, type Load } from './loads.ts'

export default function KanbanPlayground(props: KanbanProps<Load, Column>) {
	const { formatNumber } = useIntl()

	const [columns, setColumns] = useState(initialColumns)

	return (
		<Kanban
			{...props}
			columns={columns}
			getKey={(load: Load) => load.id}
			onReorder={setColumns}
			aria-label="Load dispatch board"
		>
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
								<KanbanCardHandle />
								<Text className="font-medium">{load.code}</Text>
								<Text tone="muted" className="line-clamp-2">
									{load.customer}
								</Text>
								<Text tone="muted" size="xs">
									{formatNumber(load.weight, { style: 'unit', unit: 'pound' })}
								</Text>
								<KanbanCardMenu />
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}
