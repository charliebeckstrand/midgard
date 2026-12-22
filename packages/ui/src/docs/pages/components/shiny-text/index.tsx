import api from 'virtual:docs/api/components/shiny-text'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import ShinyTextPlayground from './playground.tsx'

export default function ShinyTextPage() {
	return (
		<>
			<ExamplePlayground of={ShinyTextPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
