import api from 'virtual:docs/api/primitives/reveal'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Form from './form.tsx'
import SkeletonPlayground from './playground.tsx'
import ProfileCard from './profile-card.tsx'
import { SkeletonTone } from './skeleton-tone.tsx'
import SkeletonVariants from './skeleton-variants.tsx'

export default function SkeletonPage() {
	return (
		<>
			<SkeletonTone>
				<ExamplePlayground of={SkeletonPlayground} api={api} omit={['skeleton']} />
				<Example of={SkeletonVariants} />
				<Example of={Form} />
				<Example of={ProfileCard} />
			</SkeletonTone>
			<ApiTable api={api} />
		</>
	)
}
