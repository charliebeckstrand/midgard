import type { ScaleStep } from '../../core/density/scale'
import type { ButtonVariants, scale } from '../../recipes/kata/button'
import { k } from '../../recipes/kata/button'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link ButtonSkeleton}; the size-stepped skeleton surface. */
export type ButtonSkeletonProps = SkeletonProps<NonNullable<ButtonVariants['size']>>

/**
 * A placeholder for a Button while it loads. It is size-driven through the
 * `createSkeleton` factory.
 */
export const ButtonSkeleton = createSkeleton<ScaleStep<typeof scale>>(k.skeleton, 'ButtonSkeleton')
