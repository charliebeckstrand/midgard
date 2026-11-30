import api from 'virtual:docs/api/components/hold-button'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import Destructive from './destructive.tsx'
import Durations from './durations.tsx'
import HoldToConfirm from './hold-to-confirm.tsx'
import LifecycleCallbacks from './lifecycle-callbacks.tsx'
import HoldButtonPlayground from './playground.tsx'

export default function HoldButtonPage() {
	return (
		<>
			<ExamplePlayground of={HoldButtonPlayground} api={api} />
			<Example of={HoldToConfirm} />
			<Example of={Destructive} remount="reset" />
			<Example of={Durations} />
			<Example of={LifecycleCallbacks} />
			<ExampleState of={HoldButtonPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
