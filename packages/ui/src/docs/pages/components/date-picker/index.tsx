import api from 'virtual:docs/api/components/date-picker'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import DisabledDays from './disabled-days.tsx'
import FooterButtons from './footer-buttons.tsx'
import MultipleRanges from './multiple-ranges.tsx'
import DatePickerPlayground from './playground.tsx'
import RangesAsText from './ranges-as-text.tsx'
import ReadOnly from './read-only.tsx'
import RelativeRanges from './relative-ranges.tsx'
import ServerText from './server-text.tsx'
import TypedInput from './typed-input.tsx'
import WithPrefix from './with-prefix.tsx'

export default function DatePickerPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={DatePickerPlayground}
				api={api}
				omit={['truncate']}
				values={{ clearable: [false, true] }}
			/>
			<Example of={TypedInput} />
			<Example of={WithPrefix} />
			<Example of={RelativeRanges} />
			<Example of={MultipleRanges} />
			<Example of={RangesAsText} />
			<Example of={FooterButtons} />
			<Example of={ServerText} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={DisabledDays} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
