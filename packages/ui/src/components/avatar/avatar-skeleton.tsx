import type { AvatarVariants } from '../../recipes/kata/avatar'
import { k } from '../../recipes/kata/avatar'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link AvatarSkeleton}; `size` matches the avatar it stands in for. */
export type AvatarSkeletonProps = SkeletonProps<NonNullable<AvatarVariants['size']>>

/**
 * A placeholder for an {@link Avatar} while it loads.
 *
 * @remarks A `<span>` flowing inline, as the avatar itself does, so it stands in for one
 * anywhere an avatar can go, a line of text included.
 */
export const AvatarSkeleton = createSkeleton<NonNullable<AvatarVariants['size']>>(
	k.skeleton,
	'AvatarSkeleton',
)
