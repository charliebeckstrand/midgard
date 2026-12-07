import api from 'virtual:docs/api/primitives/mount'
import { ApiTable, Example } from '../../../kit/index.ts'
import MountPolicy from './mount-policy.tsx'

// A policy is a value of the code, so it is the same in each language.
const policies = (['always', 'lazy', 'active'] as const).map((value) => ({
	value,
	label: value,
	code: true,
}))

export default function MountHoldPage() {
	return (
		<>
			<Example
				of={MountPolicy}
				controls={{ mount: { label: 'Mount', start: 'always', options: policies } }}
			/>
			<ApiTable api={api} />
		</>
	)
}
