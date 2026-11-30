import { Heading, HeadingSkeleton } from 'ui/heading'
import { Reveal, type RevealProps } from 'ui/primitives/reveal'

export default function SkeletonPlayground(props: RevealProps) {
	return (
		<Reveal {...props} fallback={<HeadingSkeleton level={3} />}>
			<Heading level={3}>Create account</Heading>
		</Reveal>
	)
}
