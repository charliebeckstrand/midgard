import api from 'virtual:docs/api/layouts/stacked'
import { ApiTable, Example } from '../../../kit/index.ts'
import PageShell from './page-shell.tsx'

export default function StackedLayoutPage() {
	return (
		<>
			<Example of={PageShell} viewport page />
			<ApiTable api={api} />
		</>
	)
}
