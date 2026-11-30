import api from 'virtual:docs/api/components/avatar'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import AvatarGroupExample from './avatar-group.tsx'
import AvatarPlayground from './playground.tsx'

export default function AvatarPage() {
	return (
		<>
			<ExamplePlayground of={AvatarPlayground} api={api} />
			<Example of={AvatarGroupExample} />
			<ApiTable api={api} />
		</>
	)
}
