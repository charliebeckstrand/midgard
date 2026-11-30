import { useState } from 'react'
import { List, ListItem, ListLabel } from 'ui/list'
import { stages as initialStages } from './stages.ts'

export default function Disabled() {
	const [stages, setStages] = useState(initialStages)

	return (
		<List
			items={stages}
			getKey={(stage) => stage.id}
			onReorder={setStages}
			disabled
			aria-label="Stages"
		>
			{(stage) => (
				<ListItem>
					<ListLabel>{stage.label}</ListLabel>
				</ListItem>
			)}
		</List>
	)
}
