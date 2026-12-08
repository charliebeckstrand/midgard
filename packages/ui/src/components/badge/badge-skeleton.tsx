import type { BadgeVariants } from '../../recipes/kata/badge'
import { k } from '../../recipes/kata/badge'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link BadgeSkeleton}; `size` matches the badge it stands in for. */
export type BadgeSkeletonProps = SkeletonProps<NonNullable<BadgeVariants['size']>>

/**
 * A placeholder for a {@link Badge} while it loads.
 *
 * @remarks A `<span>` flowing inline, as the badge itself does, so it stands in for one
 * anywhere a badge can go, a line of text included. A `div` there would be invalid inside a
 * `<p>` and break hydration of a server-rendered tree.
 */
export const BadgeSkeleton = createSkeleton<NonNullable<BadgeVariants['size']>>(
	k.skeleton,
	'BadgeSkeleton',
)
