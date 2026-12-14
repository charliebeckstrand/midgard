import api from 'virtual:docs/api/components/badge'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import AsLink from './as-link.tsx'
import BadgePlayground from './playground.tsx'
import Removable from './removable.tsx'
import WithIcon from './with-icon.tsx'

export default function BadgePage() {
	return (
		<>
			<ExamplePlayground of={BadgePlayground} api={api} />
			<Example of={WithIcon} />
			<Example of={AsLink} />
			<Example of={Removable} remount="reset" />
			<ApiTable api={api} />
		</>
	)
}
