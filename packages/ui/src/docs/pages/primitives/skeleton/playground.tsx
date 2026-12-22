import { Heading, HeadingSkeleton } from 'ui/heading'
import { Reveal } from 'ui/primitives/reveal'

export default function SkeletonPlayground() {
	return (
		<Reveal loading={false} fallback={<HeadingSkeleton level={3} />}>
			<Heading level={3}>Create account</Heading>
		</Reveal>
	)
}
