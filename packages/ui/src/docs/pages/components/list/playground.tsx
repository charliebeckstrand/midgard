import { List, ListItem, ListLabel } from 'ui/list'
import { stages } from './stages.ts'

export default function ListPlayground() {
	return (
		<List items={stages} getKey={(stage) => stage.id} aria-label="Stages">
			{(stage) => (
				<ListItem>
					<ListLabel>{stage.label}</ListLabel>
				</ListItem>
			)}
		</List>
	)
}
