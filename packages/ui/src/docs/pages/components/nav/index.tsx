import api from 'virtual:docs/api/components/nav'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Links from './links.tsx'
import NavBarExample from './nav-bar.tsx'
import NavPlayground from './playground.tsx'
import WithContent from './with-content.tsx'
import WithIcons from './with-icons.tsx'

const variants = [
	{ value: 'solid', label: 'Solid' },
	{ value: 'outline', label: 'Outline' },
	{ value: 'plain', label: 'Plain' },
] as const

export default function NavPage() {
	return (
		<>
			<ExamplePlayground of={NavPlayground} api={api} />
			<Example of={WithIcons} />
			<Example of={Links} />
			<Example
				of={NavBarExample}
				controls={{ variant: { label: 'Variant', start: 'solid', options: variants } }}
			/>
			<Example of={WithContent} />
			<ApiTable api={api} />
		</>
	)
}
