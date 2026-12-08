import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/tabs'
import { k } from '../../recipes/kata/tabs'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link SegmentSkeleton}: an optional `size` step. */
export type SegmentSkeletonProps = SkeletonProps<ScaleStep<typeof scale>>

/**
 * A placeholder for a {@link Segment} while it loads. The optional `size` step
 * sets its size.
 * @remarks Static leaf: renders in React Server Components.
 * @see {@link Segment}
 */
export const SegmentSkeleton = createSkeleton<ScaleStep<typeof scale>>(
	k.skeleton.segment,
	'SegmentSkeleton',
)
