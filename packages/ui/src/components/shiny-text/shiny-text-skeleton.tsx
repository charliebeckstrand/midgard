import { k } from '../../recipes/kata/shiny-text'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link ShinyTextSkeleton}; the shared size-driven {@link SkeletonProps} surface. */
export type ShinyTextSkeletonProps = SkeletonProps

/**
 * A placeholder for a {@link ShinyText} while it loads.
 * @remarks Static leaf: renders in React Server Components.
 */
export const ShinyTextSkeleton = createSkeleton(k.skeleton, 'ShinyTextSkeleton')
