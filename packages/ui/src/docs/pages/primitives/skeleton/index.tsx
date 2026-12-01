import api from 'virtual:docs/api/primitives/reveal'
import skeletons from 'virtual:docs/skeletons'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Form from './form.tsx'
import SkeletonPlayground from './playground.tsx'
import ProfileCard from './profile-card.tsx'
import { SkeletonTone } from './skeleton-tone.tsx'
import SkeletonVariants from './skeleton-variants.tsx'

// A component name is code, so it is the same in each language.
const variants = skeletons.map(({ name }) => ({ value: name, label: name, code: true }))

export default function SkeletonPage() {
	return (
		<>
			<SkeletonTone>
				<ExamplePlayground of={SkeletonPlayground} api={api} omit={['skeleton']} />
				<Example
					of={SkeletonVariants}
					controls={{ variant: { label: 'Skeleton', start: 'ButtonSkeleton', options: variants } }}
				/>
				<Example of={Form} controls={{ loading: { label: 'Loading', start: true } }} />
				<Example of={ProfileCard} />
			</SkeletonTone>
			<ApiTable api={api} />
		</>
	)
}
