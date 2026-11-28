import api from 'virtual:docs/api/components/context-menu'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Disabled from './disabled.tsx'
import ContextMenuPlayground from './playground.tsx'
import Submenus from './submenus.tsx'
import WithActions from './with-actions.tsx'

export default function ContextMenuPage() {
	return (
		<>
			<ExamplePlayground
				of={ContextMenuPlayground}
				api={api}
				omit={['capped']}
				values={{ defaultItems: [false, true] }}
			/>
			<Example of={WithActions} />
			<Example of={Submenus} />
			<Example of={Disabled} />
			<ApiTable api={api} />
		</>
	)
}
