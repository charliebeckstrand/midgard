'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { ActiveIndicator } from '../../primitives/active-indicator/active-indicator'
import { useActiveIndicator } from '../../primitives/active-indicator/use-active-indicator'
import { useActiveIndicatorRadius } from '../../primitives/active-indicator/use-active-indicator-radius'
import { Polymorphic, type PolymorphicProps } from '../../primitives/polymorphic'
import { k, type PageButtonVariants } from '../../recipes/kata/pagination'
import { Tooltip } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'

type PaginationPageBaseProps = {
	/**
	 * Marks this as the active page; sets `aria-current="page"` and mounts the
	 * shared active indicator.
	 * @defaultValue false
	 */
	current?: PageButtonVariants['current']
	className?: string
}

/** Props for {@link PaginationPage}: a `current` flag plus polymorphic `<button>`/anchor attributes. */
export type PaginationPageProps = TooltipProp & PaginationPageBaseProps & PolymorphicProps<'button'>

/**
 * Single page control. Renders a `<button>` or, when `href` is set, an anchor,
 * marking itself `aria-current="page"` and mounting the scope's active
 * indicator while `current`.
 */
export function PaginationPage({
	current = false,
	className,
	children,
	href,
	'aria-current': ariaCurrent,
	tooltip,
	type,
	...props
}: PaginationPageProps) {
	const { ref: indicatorRef, tapHandlers } = useActiveIndicator()

	// The marker takes the radius of the button at each step.
	const radius = useActiveIndicatorRadius()

	return (
		<li>
			<span className={k().page.base} {...tapHandlers}>
				<Tooltip content={tooltip}>
					<Polymorphic
						as="button"
						data-slot="pagination-page"
						href={href}
						className={cn(k({ current }).page.button, className)}
						{...props}
						// After the spread, so a stray `undefined` keeps the default: a page
						// button never submits a form. A caller type wins.
						type={
							(type ??
								(href === undefined ? 'button' : undefined)) as ComponentProps<'button'>['type']
						}
						// After the spread: `current` owns the state. A consumer value
						// holds only while the page is not current.
						aria-current={current ? 'page' : ariaCurrent}
					>
						{children}
					</Polymorphic>
				</Tooltip>
				{current && (
					<ActiveIndicator ref={indicatorRef} className={radius.className} style={radius.style} />
				)}
			</span>
		</li>
	)
}
