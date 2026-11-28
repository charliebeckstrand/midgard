import api from 'virtual:docs/api/components/context-menu'
import { ApiTable, Example, Playground } from '../../../kit/index.ts'
import Disabled from './disabled.tsx'
import Glass from './glass.tsx'
import ContextMenuPlayground from './playground.tsx'
import Submenus from './submenus.tsx'
import WithActions from './with-actions.tsx'

export default function ContextMenuPage() {
	return (
		<>
			<Playground
				of={ContextMenuPlayground}
				api={api}
				omit={['capped']}
				values={{ defaultItems: [false, true] }}
			/>
			<Example of={WithActions} />
			<Example of={Submenus} />
			<Example of={Disabled} />
			<Example of={Glass} />
			<ApiTable api={api} />
		</>
	)
}
