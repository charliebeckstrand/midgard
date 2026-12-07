import api from 'virtual:docs/api/primitives/polymorphic'
import { ApiTable, Example } from '../../../kit/index.ts'
import InAServerComponent from './in-a-server-component.tsx'
import LinkOrElement from './link-or-element.tsx'

export default function PolymorphicPage() {
	return (
		<>
			<Example of={LinkOrElement} controls={{ linked: { label: 'Link', start: true } }} />
			<Example of={InAServerComponent} />
			<ApiTable api={api} />
		</>
	)
}
