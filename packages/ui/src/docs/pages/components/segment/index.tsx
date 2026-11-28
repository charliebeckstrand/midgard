import api from 'virtual:docs/api/components/segment'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledItem from './disabled-item.tsx'
import Filter from './filter.tsx'
import SegmentPlayground from './playground.tsx'
import SwitchViews from './switch-views.tsx'

export default function SegmentPage() {
	return (
		<>
			<ExamplePlayground of={SegmentPlayground} api={api} />
			<Example of={SwitchViews} />
			<Example of={Filter} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledItem} />
			<ApiTable api={api} />
		</>
	)
}
