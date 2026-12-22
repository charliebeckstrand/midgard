import api from 'virtual:docs/api/components/odometer'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Currency from './currency.tsx'
import OdometerPlayground from './playground.tsx'

export default function OdometerPage() {
	return (
		<>
			<ExamplePlayground of={OdometerPlayground} api={api} add={['value']} />
			<Example of={Currency} />
			<ApiTable api={api} />
		</>
	)
}
