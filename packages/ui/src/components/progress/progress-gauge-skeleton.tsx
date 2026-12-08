import type { ProgressGaugeVariants } from '../../recipes/kata/progress'
import { k } from '../../recipes/kata/progress'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link ProgressGaugeSkeleton}: an optional `size` matching the gauge scale. */
export type ProgressGaugeSkeletonProps = SkeletonProps<NonNullable<ProgressGaugeVariants['size']>>

/**
 * A placeholder for a {@link ProgressGauge} while it loads. It has the shape of the ring.
 * @remarks Static leaf: renders in React Server Components.
 */
export const ProgressGaugeSkeleton = createSkeleton<NonNullable<ProgressGaugeVariants['size']>>(
	k.skeleton.gauge,
	'ProgressGaugeSkeleton',
)
