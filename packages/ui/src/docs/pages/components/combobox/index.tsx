import api from 'virtual:docs/api/components/combobox'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Creatable from './creatable.tsx'
import CustomSummary from './custom-summary.tsx'
import Disabled from './disabled.tsx'
import DisabledOption from './disabled-option.tsx'
import Loading from './loading.tsx'
import ComboboxPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'
import Virtualized from './virtualized.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function ComboboxPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={ComboboxPlayground}
				api={api}
				omit={['required']}
				values={{ clearable: [false, true] }}
			/>
			<Example of={WithDescriptions} />
			<Example of={CustomSummary} />
			<Example of={Creatable} />
			<Example of={Virtualized} />
			<Example of={Loading} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={DisabledOption} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
