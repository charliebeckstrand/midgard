import api from 'virtual:docs/api/components/listbox'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledOption from './disabled-option.tsx'
import InAForm from './in-a-form.tsx'
import ListboxPlayground from './playground.tsx'
import WithDescriptions from './with-descriptions.tsx'
import WithPrefix from './with-prefix.tsx'

export default function ListboxPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={ListboxPlayground} api={api} omit={['required']} />
			<Example of={WithPrefix} />
			<Example of={WithDescriptions} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={ListboxPlayground} state="disabled" />
			<Example of={DisabledOption} />
			<ExampleState of={ListboxPlayground} state="readOnly" />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
