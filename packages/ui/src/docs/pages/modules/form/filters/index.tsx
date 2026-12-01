import api from 'virtual:docs/api/modules/form'
import {
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomControl from './custom-control.tsx'
import FiltersPlayground from './playground.tsx'
import SearchAndStatus from './search-and-status.tsx'
import WithDatePicker from './with-date-picker.tsx'

export default function FiltersTab() {
	return (
		<>
			<ExamplePlayground of={FiltersPlayground} api={api} />
			<Example of={SearchAndStatus} />
			<Example of={WithDatePicker} />
			<Example of={CustomControl} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={FiltersPlayground} state="disabled" />
		</>
	)
}
