import api from 'virtual:docs/api/components/button'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import AsLink from './as-link.tsx'
import Disabled from './disabled.tsx'
import IconOnly from './icon-only.tsx'
import ButtonPlayground from './playground.tsx'
import WithIcon from './with-icon.tsx'

export default function ButtonPage() {
	return (
		<>
			<ExamplePlayground of={ButtonPlayground} api={api} />
			<Example of={WithIcon} />
			<Example of={IconOnly} />
			<Example of={AsLink} />
			<Example of={Disabled} />
			<ApiTable api={api} />
		</>
	)
}
