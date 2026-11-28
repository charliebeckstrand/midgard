import api from 'virtual:docs/api/components/select'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import DisabledOption from './disabled-option.tsx'
import InAField from './in-a-field.tsx'
import SelectPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function SelectPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={SelectPlayground} api={api} omit={['open', 'required']} />
			<Example of={WithDescriptions} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={DisabledOption} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<Example of={InAField} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
