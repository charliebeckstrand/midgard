import { useState } from 'react'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbSeparator } from 'ui/breadcrumb'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { DialogBody, DialogHeader, DialogTitle } from 'ui/dialog'
import { Text } from 'ui/text'
import type { Task } from '../../../data/tasks.ts'
import { tasks } from '../../../data/tasks.ts'

function MatchingTasks({ onPick }: { onPick: (task: Task) => void }) {
	const query = foldText(useCommandPaletteDeferredQuery())

	return tasks
		.filter((task) => foldText(task.title).includes(query))
		.map((task) => (
			<CommandPaletteItem key={task.id} closeOnAction={false} onAction={() => onPick(task)}>
				<CommandPaletteLabel>{task.title}</CommandPaletteLabel>
			</CommandPaletteItem>
		))
}

function TaskPage({ task, onBack }: { task: Task; onBack: () => void }) {
	return (
		<>
			<DialogHeader closable>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<Button variant="flush" onClick={onBack}>
								Tasks
							</Button>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<DialogTitle>{task.title}</DialogTitle>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</DialogHeader>
			<DialogBody>
				<Text>{task.description}</Text>
			</DialogBody>
		</>
	)
}

export default function WithPage() {
	const [open, setOpen] = useState(false)

	const [task, setTask] = useState<Task>()

	return (
		<>
			<Button
				onClick={() => {
					setTask(undefined)
					setOpen(true)
				}}
			>
				Search tasks
			</Button>
			<CommandPalette
				open={open}
				onOpenChange={setOpen}
				triggerShortcut={false}
				height="fit"
				page={task && <TaskPage task={task} onBack={() => setTask(undefined)} />}
			>
				<MatchingTasks onPick={setTask} />
			</CommandPalette>
		</>
	)
}
