import api from 'virtual:docs/api/components/audio'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import AudioPlayground from './playground.tsx'

export default function AudioPage() {
	return (
		<>
			<ExamplePlayground of={AudioPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
