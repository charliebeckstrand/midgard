import api from 'virtual:docs/api/components/search-input'
import {
	ApiTable,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import SearchInputPlayground from './playground.tsx'

export default function SearchInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={SearchInputPlayground}
				api={api}
				values={{ clearable: [false, true] }}
			/>
			<ExampleControlled of={Controlled} />
			<ExampleState of={SearchInputPlayground} state="disabled" />
			<ExampleState of={SearchInputPlayground} state="readOnly" />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
