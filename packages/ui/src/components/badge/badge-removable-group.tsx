import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/badge'
import type { FlexProps } from '../../structure/flex'
import { Flex } from '../../structure/flex'

/** Props for {@link BadgeRemovableGroup}. */
export type BadgeRemovableGroupProps = Omit<FlexProps, 'as' | 'direction' | 'gap' | 'wrap'>

/**
 * A list of {@link BadgeRemovable} chips in a row that wraps. Give each chip
 * `role="listitem"`.
 *
 * @remarks
 * On a coarse pointer, the hit area of a remove button grows to 44px, and the
 * group puts two rows 44px apart, center to center. So the hit areas of two
 * rows meet and do not overlap. On a fine pointer, the group caps each hit
 * area at the space between the buttons of two rows.
 * Static leaf: renders in React Server Components.
 */
export function BadgeRemovableGroup({ className, ...props }: BadgeRemovableGroupProps) {
	return (
		<Flex
			data-slot="badge-removable-group"
			className={cn(k.removableGroup, className)}
			{...props}
			wrap
			role="list"
		/>
	)
}
