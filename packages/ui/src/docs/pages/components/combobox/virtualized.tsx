import { useState } from 'react'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import { foldText } from 'ui/core'
import { Field, Label } from 'ui/fieldset'

const tasks = Array.from(
	{ length: 5000 },
	(_, index) => `TASK-${String(index + 1).padStart(4, '0')}`,
)

function MatchingTasks({ selected }: { selected: string | null }) {
	const query = foldText(useComboboxDeferredQuery())

	const matches = tasks.filter((task) => foldText(task).includes(query))

	return (
		<ComboboxOptions
			items={matches}
			getKey={(task) => task}
			isSelected={(task) => task === selected}
		>
			{(task) => (
				<ComboboxOption value={task}>
					<ComboboxLabel>{task}</ComboboxLabel>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

export default function Virtualized() {
	const [task, setTask] = useState<string | null>(null)

	return (
		<Field>
			<Label>Task</Label>
			<Combobox
				value={task}
				onValueChange={setTask}
				placeholder="Search 5,000 tasks"
				displayValue={(value) => value}
			>
				<MatchingTasks selected={task} />
			</Combobox>
		</Field>
	)
}
