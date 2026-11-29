'use client'

import { type Ref, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { ActiveIndicator } from '../../primitives/active-indicator'
import { useActiveIndicatorRadius } from '../../primitives/active-indicator/use-active-indicator-radius'
import { PolymorphicStatic } from '../../primitives/polymorphic'
import { TouchTarget } from '../../primitives/touch-target'
import { HeadlessProvider } from '../../providers/headless'
import { k, type scale } from '../../recipes/kata/sidebar'
import { hasContent, partitionByType } from '../../utilities/children'
import { Button } from '../button'
import { Icon } from '../icon'
import type { NavMenuItemProps } from '../nav'
import { useNavItem } from '../nav/use-nav-item'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import { useInSidebarList, useSidebarMini } from './context'
import { SidebarLabel } from './sidebar-label'

/** Props for {@link SidebarItem}: the `NavItem` surface, with its `value`, plus a `size` step. */
export type SidebarItemProps = NavMenuItemProps & {
	/**
	 * The density step of the row: `xs` to `xl`. Omit it to take the step of the
	 * nearest density scope. A step makes the row a density scope, so the icon
	 * and the slots take the step too.
	 */
	size?: ScaleStep<typeof scale>
}

/**
 * Navigation row inside a `Sidebar`, rendering as a `Button` (or `Link` when
 * `href` is set) marked `aria-current` while `current`: `"page"` on a link, and
 * `"true"` on a button, which switches a view in the page. The current state
 * comes from `current` first. Without `current`, an item with a `value` is
 * current when the `value` matches the `value` of the `Sidebar`, and a click
 * sets the `value` of the `Sidebar`. Without `current` or `value`, a link is
 * current when its `href` matches the `pathname` of `UIProvider` (see `match`).
 * This order is the order of `NavItem`. Wraps in an
 * `<li>` inside a `SidebarList`, else a `<div>`. A `prefix`/`suffix` affix
 * flips the row to a flex layout. Its slots join the cross-axis roving model,
 * and sit inside the shared hover tint and focus ring. Trailing controls go in
 * `suffix`, beside the button, because an interactive control inside the
 * `<button>` breaks markup. Under the parent's mini rail the label is hidden in
 * place (preserving the accessible name) and echoed into a hover tooltip. The
 * tooltip holds only the `SidebarLabel` children, or all the children when the
 * row has no label. The tooltip repeats the name, so it does not describe the
 * button. An `aria-describedby` that you give stays. The row that is current
 * at its mount is the initial scroll target of its scroller
 * (`scroll-initial-target`): where the browser supports it, the first layout
 * puts the row at the top of the view. A row that becomes current later is not
 * a target, so a selection does not move the scroll.
 */
export function SidebarItem({
	icon,
	value,
	current,
	match,
	size,
	className,
	children,
	closeOnClick,
	prefix,
	suffix,
	onClick,
	...props
}: SidebarItemProps) {
	const {
		ref: itemRef,
		current: isCurrent,
		ariaCurrent,
		indicator: { ref: indicatorRef, tapHandlers },
		handleClick,
	} = useNavItem({ current, value, href: props.href, match, closeOnClick, onClick })

	// The marker takes the radius of the item at each step.
	const radius = useActiveIndicatorRadius(size)

	// The row is the initial scroll target only while it stays current from its
	// mount. When the current row changes, no row is a target, so a browser that
	// applies a new target again does not scroll the sidebar on a selection.
	const [initialTarget, setInitialTarget] = useState(isCurrent)

	if (initialTarget && !isCurrent) setInitialTarget(false)

	// Inside a SidebarList the wrapper is an <li>; standalone it is a <div>. The
	// wrapper holds the affix slots, which can hold flow content.
	const inList = useInSidebarList()

	const Wrapper = inList ? 'li' : 'div'

	// The mini-rail tooltip (portaled past the rail's group-scoped hiding)
	// surfaces only the labels.
	const labels = partitionByType(children, SidebarLabel).matched

	const tooltip = labels.length > 0 ? labels : children

	// Affixes render as siblings of the inner button, not nested inside it;
	// a slot can host its own interactive element. With an affix present the
	// row goes flex and takes over the interaction chrome (`affix`),
	// so the slots sit inside the hover tint and focus ring.
	const hasPrefix = hasContent(prefix)

	const hasSuffix = hasContent(suffix)

	const hasAffix = hasPrefix || hasSuffix

	const slots = k.item({ affix: hasAffix })

	// Resolved by the Sidebar root: false in the drawer of a layout, so the
	// drawer keeps plain items.
	const mini = useSidebarMini()

	const inner = (
		<Button
			// Navigation writes no field, so a locked scope, such as a submitting
			// form, leaves it live.
			lockable={false}
			data-current={dataAttr(isCurrent)}
			data-initial-target={dataAttr(initialTarget)}
			className={cn(
				slots.button,
				// In the mini rail this Button is the tooltip trigger; restore the nav
				// cursor over the trigger's help-cursor default.
				mini && '*:cursor-pointer',
				className,
			)}
			onClick={handleClick}
			// Consumer props spread first; the type, the anchor the Sidebar's roving
			// selects on, and the current marker below take precedence. A link takes
			// no type, because the type of an anchor names a MIME type.
			{...props}
			type={props.href === undefined ? 'button' : undefined}
			data-slot="sidebar-item-inner"
			aria-current={ariaCurrent}
			// The rail tooltip echoes the accessible name, so its description would
			// repeat the name. The explicit key wins over the description of the
			// trigger, and keeps the description of the consumer.
			aria-describedby={props['aria-describedby']}
		>
			<TouchTarget>
				{icon && <Icon icon={icon} />}
				{children}
			</TouchTarget>
		</Button>
	)

	return (
		<PolymorphicStatic
			as={Wrapper}
			ref={itemRef as Ref<HTMLLIElement & HTMLDivElement>}
			data-slot="sidebar-item"
			density={size}
			className={slots.base}
			{...tapHandlers}
		>
			{hasPrefix && (
				<div data-slot="sidebar-item-prefix" data-density="slot" className={slots.prefix}>
					{prefix}
				</div>
			)}
			<HeadlessProvider>
				{mini ? (
					// The label renders twice: visually hidden inside the rail button
					// (keeping the accessible name) and as the tooltip surface.
					<Tooltip placement="right">
						<TooltipTrigger>{inner}</TooltipTrigger>
						<TooltipContent>{tooltip}</TooltipContent>
					</Tooltip>
				) : (
					inner
				)}
			</HeadlessProvider>
			{hasSuffix && (
				<div data-slot="sidebar-item-suffix" data-density="slot" className={slots.suffix}>
					{suffix}
				</div>
			)}
			{isCurrent && (
				// A current affixed row re-draws its focus ring on the active indicator,
				// the topmost full-row surface; a plain row keeps the default.
				<ActiveIndicator
					ref={indicatorRef}
					className={cn(radius.className, slots.indicator)}
					style={radius.style}
				/>
			)}
		</PolymorphicStatic>
	)
}
