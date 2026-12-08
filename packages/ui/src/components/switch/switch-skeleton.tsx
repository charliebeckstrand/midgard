import type { ScaleStep } from '../../core/density/scale'
import type { SwitchVariants, scale } from '../../recipes/kata/switch'
import { k } from '../../recipes/kata/switch'
import type { SkeletonProps } from '../placeholder/placeholder-skeleton'
import { createSkeleton } from '../placeholder/placeholder-skeleton'

/** Props for {@link SwitchSkeleton}: the placeholder `size` matching the switch's size scale. */
export type SwitchSkeletonProps = SkeletonProps<NonNullable<SwitchVariants['size']>>

/** A placeholder for a {@link Switch} while it loads. It is sized to the switch's size scale. */
export const SwitchSkeleton = createSkeleton<ScaleStep<typeof scale.switch>>(
	k.skeleton,
	'SwitchSkeleton',
)
