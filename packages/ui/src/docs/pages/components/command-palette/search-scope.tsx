import { CircleDashed, List } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { tasks } from '../../../data/tasks.ts'

function MatchingTasks({ open }: { open: boolean }) {
	const query = foldText(useCommandPaletteDeferredQuery())

	return tasks
		.filter((task) => (task.status !== 'done' || !open) && foldText(task.title).includes(query))
		.map((task) => (
			<CommandPaletteItem key={task.id}>
				<CommandPaletteLabel>{task.title}</CommandPaletteLabel>
			</CommandPaletteItem>
		))
}

export default function SearchScope() {
	const [open, setOpen] = useState(false)

	const [scope, setScope] = useState('all')

	return (
		<>
			<Button onClick={() => setOpen(true)}>Search tasks</Button>
			<CommandPalette
				open={open}
				onOpenChange={setOpen}
				triggerShortcut={false}
				placeholder={scope === 'all' ? 'Search all tasks' : 'Search open tasks'}
				actions={
					<Segment value={scope} onValueChange={(value) => setScope(value ?? 'all')}>
						<SegmentControl aria-label="Where to search">
							<SegmentItem value="all" aria-label="All tasks">
								<Icon icon={<List />} />
							</SegmentItem>
							<SegmentItem value="open" aria-label="Open tasks">
								<Icon icon={<CircleDashed />} />
							</SegmentItem>
						</SegmentControl>
					</Segment>
				}
			>
				<MatchingTasks open={scope === 'open'} />
			</CommandPalette>
		</>
	)
}
