'use client'

import { cn } from '../../core/cn'
import { type LinkProps as PrimitiveLinkProps, useLink } from '../../primitives/link/context'
import { resolveLinkRel } from '../../primitives/link/link-rel'
import { k, type LinkVariants } from '../../recipes/kata/link'
import { TooltipWrap } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'

/** Props for {@link Link}: `color`/`underline` variants atop the injected link primitive's props. */
export type LinkProps = TooltipProp & Omit<PrimitiveLinkProps, 'color'> & LinkVariants

/**
 * A styled link that uses the link component of the app, from `useLink`. Thus a
 * router's `Link` can drive navigation.
 *
 * @remarks
 * `underline` draws the underline at rest, not only on hover. Give a link in
 * running text `underline`, also with a `color`. With the default
 * `color: current`, the link has the color of the text around it. A `color`
 * alone does not mark the link (WCAG 1.4.1): no shade of a hue has 3:1 against
 * both the page and the text around it. On keyboard focus, the link shows the
 * focus ring of the library, not the outline of the browser.
 *
 * `tooltip` adds a tooltip, as on `Button`.
 */
export function Link({
	href,
	color,
	underline,
	className,
	target,
	rel,
	tooltip,
	...props
}: LinkProps) {
	const { component: LinkComponent } = useLink()

	return (
		<TooltipWrap tooltip={tooltip} name={props['aria-label']}>
			<LinkComponent
				href={href}
				data-slot="link"
				target={target}
				rel={resolveLinkRel(target, rel)}
				className={cn(k({ color, underline }).base, className)}
				{...props}
			/>
		</TooltipWrap>
	)
}
