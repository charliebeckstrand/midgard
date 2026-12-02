'use client'

import type { Ref } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { ActiveIndicator } from '../../primitives/active-indicator/active-indicator'
import { useActiveIndicatorRadius } from '../../primitives/active-indicator/use-active-indicator-radius'
import { TouchTarget } from '../../primitives/touch'
import { HeadlessProvider } from '../../providers/headless'
import { k } from '../../recipes/kata/nav'
import { hasContent } from '../../utilities/children'
import { Button } from '../button'
import { Icon } from '../icon'
import { type NavItemProps, useNavItem } from './use-nav-item'

/**
 * Removes `K` from each arm of the union `T`. A plain `Omit` on a union keeps
 * only the keys that each arm has.
 *
 * @internal
 */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/**
 * Props for {@link NavItem}: the canonical {@link NavItemProps} plus `value` to
 * bind the item to the surrounding {@link Nav}'s selection state.
 */
// The native `value` of the `<button>` is wider than the selection value, so
// each arm drops it before the selection `value` joins.
export type NavMenuItemProps = OmitEach<NavItemProps, 'value'> & {
	/** The key of the item. The item is current when it matches the `value` of the enclosing {@link Nav} or `Sidebar`. */
	value?: string
}

/**
 * Navigation link/button within a {@link NavList}. Renders a polymorphic
 * {@link Button} as an `<li>`, marking itself `aria-current` and mounting
 * the scope's active indicator when current. Current resolves from `current`,
 * else from the `value` selection binding, else from an `href` that matches the
 * `pathname` of `UIProvider` (see `match`). Hosts `prefix`/`suffix` affix slots outside the
 * inner button and closes an enclosing offcanvas on click unless `closeOnClick` is `false`.
 * A Ctrl, Meta, or Alt click on a link is for the browser, such as a new tab, so
 * the item does not change the selection or close the offcanvas. In a
 * {@link NavBar}, the item that is current at the mount is the initial scroll
 * target of the row (`scroll-initial-target`), so the first layout puts it in
 * view.
 *
 * The height, the text, and the icon take the step of the nearest density
 * scope. At `md` the item is `p-2` with `text-base` and a `size-5` icon. Each
 * affix slot is a density scope one step below the item, so an Icon, a Badge,
 * or a Button in a slot steps down with no `size`.
 *
 * @remarks
 * `aria-current` marks the current item for assistive tech: `"page"` on a link
 * (`href`), and `"true"` on a button, which switches a view in the page. The visual
 * active indicator animates between siblings within the enclosing
 * {@link NavList}'s active-indicator scope.
 */
export function NavItem({
	icon,
	value,
	current,
	match,
	className,
	children,
	closeOnClick,
	prefix,
	suffix,
	onClick,
	...props
}: NavMenuItemProps) {
	const {
		ref: itemRef,
		current: isCurrent,
		initialTarget,
		ariaCurrent,
		indicator: { ref: indicatorRef, tapHandlers },
		handleClick,
	} = useNavItem({ current, value, href: props.href, match, closeOnClick, onClick })

	// The marker takes the radius of the item at each step.
	const radius = useActiveIndicatorRadius()

	// Affixes render as siblings of the inner button, not nested inside it; a
	// slot can host its own interactive element. With an affix present the row
	// goes flex and takes over the interaction chrome (the `affix` axis of the
	// unit), so the slots sit inside the hover tint and focus ring.
	const hasPrefix = hasContent(prefix)

	const hasSuffix = hasContent(suffix)

	const hasAffix = hasPrefix || hasSuffix

	const slots = k.item({ affix: hasAffix })

	return (
		<li
			ref={itemRef as Ref<HTMLLIElement>}
			data-slot="nav-item"
			className={slots.base}
			{...tapHandlers}
		>
			{hasPrefix && (
				// Each slot is a density scope one step below the item. A slot is a
				// `<div>`, so it can hold flow content.
				<div data-slot="nav-item-prefix" data-density="slot" className={slots.prefix}>
					{prefix}
				</div>
			)}
			<HeadlessProvider>
				<Button
					// Navigation writes no field, so a locked scope, such as a submitting
					// form, leaves it live.
					lockable={false}
					data-current={dataAttr(isCurrent)}
					data-initial-target={dataAttr(initialTarget)}
					className={cn(slots.button, className)}
					onClick={handleClick}
					// Consumer props spread first; the type, the anchor a kata
					// `has-[]` rule reads, and the current marker below take precedence.
					// A link takes no type, because the type of an anchor names a MIME type.
					{...props}
					type={props.href === undefined ? 'button' : undefined}
					data-slot="nav-item-inner"
					aria-current={ariaCurrent}
				>
					<TouchTarget>
						{icon && <Icon icon={icon} />}
						{children}
					</TouchTarget>
				</Button>
			</HeadlessProvider>
			{hasSuffix && (
				<div data-slot="nav-item-suffix" data-density="slot" className={slots.suffix}>
					{suffix}
				</div>
			)}
			{isCurrent && (
				<ActiveIndicator
					ref={indicatorRef}
					className={cn(radius.className, slots.indicator)}
					style={radius.style}
				/>
			)}
		</li>
	)
}
