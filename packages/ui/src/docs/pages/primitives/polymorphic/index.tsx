import api from 'virtual:docs/api/primitives/polymorphic'
import { ApiTable, Example } from '../../../kit/index.ts'
import InAServerComponent from './in-a-server-component.tsx'
import LinkOrButton from './link-or-button.tsx'

export default function PolymorphicPage() {
	return (
		<>
			<Example of={LinkOrButton} />
			<Example of={InAServerComponent} />
			<ApiTable api={api} />
		</>
	)
}
