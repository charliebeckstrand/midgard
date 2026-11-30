import api from 'virtual:docs/api/modules/query'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Builder from './builder.tsx'
import Chips from './chips.tsx'
import Controlled from './controlled.tsx'
import CustomEditor from './custom-editor.tsx'
import FilterRows from './filter-rows.tsx'
import QueryPlayground from './playground.tsx'
import ReadOnlyAndDisabled from './read-only-and-disabled.tsx'
import Reorder from './reorder.tsx'
import SaveInTheAddress from './save-in-the-address.tsx'

export default function QueryPage() {
	return (
		<>
			<ExamplePlayground of={QueryPlayground} api={api} omit={['reorder']} />
			<Example of={Builder} />
			<Example of={FilterRows} />
			<Example of={SaveInTheAddress} />
			<Example of={Chips} />
			<Example of={ReadOnlyAndDisabled} />
			<Example of={Reorder} />
			<Example of={CustomEditor} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={QueryPlayground} state="disabled" />
			<ExampleState of={QueryPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
