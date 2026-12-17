import api from 'virtual:docs/api/components/listbox'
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
import InAForm from './in-a-form.tsx'
import ListboxPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Virtualized from './virtualized.tsx'
import WithDescriptions from './with-descriptions.tsx'
import WithPrefix from './with-prefix.tsx'

export default function ListboxPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={ListboxPlayground}
				api={api}
				omit={['required']}
				values={{ clearable: [false, true], truncate: [true, false] }}
			/>
			<Example of={WithPrefix} />
			<Example of={WithDescriptions} />
			<Example of={Virtualized} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={DisabledOption} />
			<Example of={ReadOnly} />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
