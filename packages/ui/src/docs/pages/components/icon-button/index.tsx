import api from 'virtual:docs/api/components/icon-button'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import Actions from './actions.tsx'
import AsLink from './as-link.tsx'
import Flush from './flush.tsx'
import HeldToggle from './held-toggle.tsx'
import MuteToggle from './mute-toggle.tsx'
import IconButtonPlayground from './playground.tsx'
import ThemeToggle from './theme-toggle.tsx'

export default function IconButtonPage() {
	return (
		<>
			<ExamplePlayground of={IconButtonPlayground} api={api} omit={['active']} />
			<Example of={Actions} />
			<Example of={ThemeToggle} />
			<Example of={MuteToggle} />
			<Example of={HeldToggle} />
			<Example of={AsLink} />
			<Example of={Flush} />
			<ExampleState of={IconButtonPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
