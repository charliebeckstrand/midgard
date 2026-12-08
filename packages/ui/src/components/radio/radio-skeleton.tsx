import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/radio'
import { k } from '../../recipes/kata/radio'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link RadioSkeleton}: the placeholder `size` of the radio and an optional `className`. */
export type RadioSkeletonProps = SkeletonProps<ScaleStep<typeof scale>>

/** A placeholder for a {@link Radio} while it loads. */
export const RadioSkeleton = createSkeleton<ScaleStep<typeof scale>>(k.skeleton, 'RadioSkeleton')
