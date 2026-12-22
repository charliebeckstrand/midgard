import { Button } from 'ui/button'
import { Group } from 'ui/group'

export default function GroupPlayground() {
	return (
		<Group>
			<Button variant="outline">Cut</Button>
			<Button variant="outline">Copy</Button>
			<Button variant="outline">Paste</Button>
		</Group>
	)
}
