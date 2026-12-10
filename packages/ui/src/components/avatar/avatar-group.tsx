import type { ComponentProps, ReactNode } from 'react'
import { cloneElement, isValidElement } from 'react'
import { cn } from '../../core/cn'
import { PolymorphicStatic } from '../../primitives/polymorphic'
import type { AvatarVariants } from '../../recipes/kata/avatar'
import { k } from '../../recipes/kata/avatar'
import { flattenFragments } from '../../utilities/children'
import { AvatarGroupOverflow } from './avatar-group-overflow'

/**
 * Props for {@link AvatarGroup}: `<div>` attributes, and `size`, the density step
 * of the avatars and their status dots.
 */
export type AvatarGroupProps = Omit<ComponentProps<'div'>, 'children'> & {
	/**
	 * The size of each avatar. The group writes it as a density scope: it writes
	 * `data-density` and opens the density context around the children, so
	 * static and client descendants take the same step. Without it, the avatars
	 * take the step of the nearest density scope.
	 */
	size?: AvatarVariants['size']
	/**
	 * The most avatars that show. Past it, the group shows the first `max`
	 * avatars and one avatar that counts the rest, such as `+3`. The name of
	 * that avatar is "3 more", in the language of the reader. The count goes
	 * into each Fragment. A `max` below 1 counts as 1.
	 * @defaultValue Unset: each avatar shows.
	 */
	max?: number
	children: ReactNode
}

/**
 * Overlapping row of avatars. Static leaf: renders in React Server
 * Components. The group is the density scope of its avatars and their status
 * dots, so children need no size of their own. The ring lands on each
 * avatar circle, also inside a with-status wrapper. `max` caps the avatars
 * that show, and adds an overflow count. To name the group, give it
 * `role="group"` and an `aria-label`.
 */
export function AvatarGroup({ size, max, className, children, ...props }: AvatarGroupProps) {
	return (
		<PolymorphicStatic
			as="div"
			data-slot="avatar-group"
			density={size}
			className={cn(k().group, className)}
			{...props}
		>
			{max === undefined ? children : capAvatars(children, max)}
		</PolymorphicStatic>
	)
}

/**
 * The first `max` avatars of `children`, and an overflow avatar that counts
 * the rest. The count goes into each Fragment. A `max` below 1, or one that
 * is not a number, counts as 1. With no avatar past `max`, the children show
 * as they are.
 *
 * @internal
 */
function capAvatars(children: ReactNode, max: number): ReactNode {
	const avatars = flattenFragments(children).filter(({ node }) => node != null)

	const shown = Math.max(1, Math.floor(max) || 1)

	if (avatars.length <= shown) return children

	return (
		<>
			{avatars
				.slice(0, shown)
				.map(({ node, key }) => (isValidElement(node) ? cloneElement(node, { key }) : node))}
			<AvatarGroupOverflow count={avatars.length - shown} />
		</>
	)
}
