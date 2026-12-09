import type { ComponentProps } from 'react'
import { CurrentContent } from '../../primitives/current/current-content'
import { CurrentContents } from '../../primitives/current/current-contents'

/** Props for {@link NavContents}: the underlying current-content wrapper props with `slotPrefix` fixed to `"nav"`. */
export type NavContentsProps = Omit<ComponentProps<typeof CurrentContents>, 'slotPrefix'>
/** Props for {@link NavContent}: the underlying current-content props with `slotPrefix` fixed to `"nav"`. */
export type NavContentProps = Omit<
	ComponentProps<typeof CurrentContent>,
	'slotPrefix' | 'data-slot'
> & {
	/**
	 * Panel slot identifier. Set it to rename the anchor.
	 *
	 * @defaultValue 'nav-content'
	 */
	'data-slot'?: string
}

/**
 * Container that swaps in the panel matching the {@link Nav}'s active `value`; collects the {@link NavContent} children.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Put each {@link NavContent} directly in the container, with no element
 * between them. The outgoing panel takes the position of the container while
 * it exits.
 */
export function NavContents(props: NavContentsProps) {
	return <CurrentContents slotPrefix="nav" {...props} />
}

/**
 * A single keyed panel shown when its key matches the {@link Nav}'s active `value`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function NavContent(props: NavContentProps) {
	return <CurrentContent slotPrefix="nav" {...props} />
}
