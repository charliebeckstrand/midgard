import type { ProgressTrackVariants } from '../../recipes/kata/progress'
import { k } from '../../recipes/kata/progress'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link ProgressBarSkeleton}: an optional `size` matching the track scale. */
export type ProgressBarSkeletonProps = SkeletonProps<NonNullable<ProgressTrackVariants['size']>>

/**
 * A placeholder for a {@link ProgressBar} while it loads. It has the shape of the track.
 * @remarks Static leaf: renders in React Server Components.
 */
export const ProgressBarSkeleton = createSkeleton<NonNullable<ProgressTrackVariants['size']>>(
	k.skeleton.bar,
	'ProgressBarSkeleton',
)
