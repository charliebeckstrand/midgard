import api from 'virtual:docs/api/components/group'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import ItemCount from './item-count.tsx'
import GroupPlayground from './playground.tsx'
import WithInputs from './with-inputs.tsx'
import WithMenuAndPickers from './with-menu-and-pickers.tsx'

export default function GroupPage() {
	return (
		<>
			<ExamplePlayground of={GroupPlayground} api={api} />
			<Example of={ItemCount} />
			<Example of={WithInputs} />
			<Example of={WithMenuAndPickers} />
			<ApiTable api={api} />
		</>
	)
}
