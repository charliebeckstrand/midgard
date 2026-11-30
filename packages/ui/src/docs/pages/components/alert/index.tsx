import api from 'virtual:docs/api/components/alert'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Color from './color.tsx'
import Controlled from './controlled.tsx'
import AlertPlayground from './playground.tsx'
import WithActions from './with-actions.tsx'
import WithDescription from './with-description.tsx'

export default function AlertPage() {
	return (
		<>
			<ExamplePlayground
				of={AlertPlayground}
				api={api}
				omit={['closable', 'announceOnMount', 'color']}
			/>
			<Example of={WithDescription} />
			<Example of={WithActions} />
			<Example of={Color} />
			<ExampleControlled of={Controlled} remount="reset" />
			<ApiTable api={api} />
		</>
	)
}
