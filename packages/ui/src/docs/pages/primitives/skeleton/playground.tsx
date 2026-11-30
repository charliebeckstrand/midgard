import { Heading, HeadingSkeleton } from 'ui/heading'
import { ReadyReveal, type ReadyRevealProps } from 'ui/primitives/ready-reveal'

export default function SkeletonPlayground(props: ReadyRevealProps) {
	return (
		<ReadyReveal {...props} placeholder={<HeadingSkeleton level={3} />}>
			<Heading level={3}>Create account</Heading>
		</ReadyReveal>
	)
}
