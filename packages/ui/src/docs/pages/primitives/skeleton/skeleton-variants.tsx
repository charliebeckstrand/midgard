import skeletons from 'virtual:docs/skeletons'

// Each component that has a skeleton exports it. The picker over the example
// sets `variant` to the name of one of them.
export default function SkeletonVariants({ variant }: { variant: string }) {
	const Skeleton = skeletons.find(({ name }) => name === variant)?.component

	return Skeleton && <Skeleton />
}
