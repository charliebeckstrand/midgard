import api from 'virtual:docs/api/components/fieldset'
import { ApiTable, Example, ExamplePlayground, FrameDefaults } from '../../../kit/index.ts'
import Disabled from './disabled.tsx'
import LabelWithHint from './label-with-hint.tsx'
import FieldsetPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Severity from './severity.tsx'

export default function FieldsetPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={FieldsetPlayground} api={api} />
			<Example of={Severity} />
			<Example of={LabelWithHint} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
