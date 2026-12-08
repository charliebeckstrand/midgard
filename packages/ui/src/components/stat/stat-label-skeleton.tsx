import { k } from '../../recipes/kata/stat'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link StatLabelSkeleton}: an optional `className`. */
export type StatLabelSkeletonProps = SkeletonProps

/** A placeholder for a StatLabel while it loads. */
export const StatLabelSkeleton = createSkeleton(k.skeleton.label, 'StatLabelSkeleton')
