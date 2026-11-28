import api from 'virtual:docs/api/components/date-picker'
import { ApiTable, Example, FrameDefaults, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import FooterButtons from './footer-buttons.tsx'
import Glass from './glass.tsx'
import MultipleRanges from './multiple-ranges.tsx'
import DatePickerPlayground from './playground.tsx'
import RangesAsText from './ranges-as-text.tsx'
import ReadOnly from './read-only.tsx'
import RelativeRanges from './relative-ranges.tsx'
import TypedInput from './typed-input.tsx'

export default function DatePickerPage() {
	return (
		<FrameDefaults box="column">
			<Playground of={DatePickerPlayground} api={api} omit={['open', 'truncate']} />
			<Example of={TypedInput} />
			<Example of={RelativeRanges} />
			<Example of={MultipleRanges} />
			<Example of={RangesAsText} />
			<Example of={FooterButtons} />
			<Example of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Glass} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
