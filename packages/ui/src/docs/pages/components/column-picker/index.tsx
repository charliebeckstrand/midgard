import api from 'virtual:docs/api/components/column-picker'
import { ApiTable, Example, ExamplePlayground, FrameDefaults } from '../../../kit/index.ts'
import Loading from './loading.tsx'
import Narrow from './narrow.tsx'
import ColumnPickerPlayground from './playground.tsx'
import Virtualized from './virtualized.tsx'
import WithSummary from './with-summary.tsx'

export default function ColumnPickerPage() {
	return (
		<>
			<FrameDefaults box="surface">
				<ExamplePlayground of={ColumnPickerPlayground} api={api} />
				<Example of={WithSummary} />
				<Example of={Narrow} />
				<Example of={Virtualized} />
				<Example of={Loading} />
			</FrameDefaults>
			<ApiTable api={api} />
		</>
	)
}
