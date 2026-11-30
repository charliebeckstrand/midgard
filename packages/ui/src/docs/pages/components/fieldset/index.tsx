import api from 'virtual:docs/api/components/fieldset'
import {
	ApiTable,
	Example,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import LabelWithHint from './label-with-hint.tsx'
import FieldsetPlayground from './playground.tsx'
import Severity from './severity.tsx'

export default function FieldsetPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={FieldsetPlayground} api={api} />
			<Example of={Severity} />
			<Example of={LabelWithHint} />
			<ExampleState of={FieldsetPlayground} state="disabled" />
			<ExampleState of={FieldsetPlayground} state="readOnly" />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
