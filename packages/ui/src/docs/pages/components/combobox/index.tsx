import api from 'virtual:docs/api/components/combobox'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Creatable from './creatable.tsx'
import CustomSummary from './custom-summary.tsx'
import DisabledOption from './disabled-option.tsx'
import ComboboxPlayground from './playground.tsx'
import Validation from './validation.tsx'
import Virtualized from './virtualized.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function ComboboxPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={ComboboxPlayground} api={api} omit={['required']} />
			<Example of={WithDescriptions} />
			<Example of={CustomSummary} />
			<Example of={Creatable} />
			<Example of={Virtualized} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={ComboboxPlayground} state="disabled" />
			<Example of={DisabledOption} />
			<ExampleState of={ComboboxPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
