import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/sparkline'
import { k } from '../../recipes/kata/sparkline'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link SparklineSkeleton}: an optional `size` matching the chart scale. */
export type SparklineSkeletonProps = SkeletonProps<ScaleStep<typeof scale>>

/**
 * A placeholder for a {@link Sparkline} while it loads.
 * @remarks Static leaf: renders in React Server Components.
 */
export const SparklineSkeleton = createSkeleton<ScaleStep<typeof scale>>(
	k.skeleton,
	'SparklineSkeleton',
)
