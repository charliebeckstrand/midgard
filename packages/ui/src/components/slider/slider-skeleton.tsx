import type { ScaleStep } from '../../core/density/scale'
import type { SliderVariants, scale } from '../../recipes/kata/slider'
import { k } from '../../recipes/kata/slider'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link SliderSkeleton}, including the `size` step to match the real control. */
export type SliderSkeletonProps = SkeletonProps<NonNullable<SliderVariants['size']>>

/**
 * A placeholder for a {@link Slider} while it loads. It has the shape of the
 * track; pass the same `size`.
 */
export const SliderSkeleton = createSkeleton<ScaleStep<typeof scale>>(k.skeleton, 'SliderSkeleton')
