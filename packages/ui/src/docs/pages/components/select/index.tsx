import api from 'virtual:docs/api/components/select'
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
import InAField from './in-a-field.tsx'
import SelectPlayground from './playground.tsx'
import Validation from './validation.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function SelectPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={SelectPlayground}
				api={api}
				omit={['required']}
				values={{ clearable: [false, true], truncate: [true, false] }}
			/>
			<Example of={WithDescriptions} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={SelectPlayground} state="disabled" />
			<Example of={DisabledOption} />
			<ExampleState of={SelectPlayground} state="readOnly" />
			<Example of={Validation} />
			<Example of={InAField} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
