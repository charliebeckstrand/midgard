import type { ReactNode } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { PolymorphicStaticProps } from '../../primitives/polymorphic'
import { PolymorphicStatic } from '../../primitives/polymorphic'
import type { BadgeVariants } from '../../recipes/kata/badge'
import { k } from '../../recipes/kata/badge'
import { Tooltip } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'

// The badge sets `interactive` from `href`, so the prop is not open.
type BadgeBaseProps = Omit<BadgeVariants, 'interactive'> & {
	className?: string
	/** Leading content (typically an icon), rendered before `children`. */
	prefix?: ReactNode
	/** Trailing content (typically an icon), rendered after `children`. */
	suffix?: ReactNode
}

/** Props for {@link Badge}; recipe variants plus prefix/suffix slots and the polymorphic `<span>`/`href`/`render` surface. */
export type BadgeProps = TooltipProp & BadgeBaseProps & PolymorphicStaticProps<'span', 'prefix'>

/**
 * A small label for a status, a count, or a tag. It can show a `prefix` icon
 * and a `suffix` icon. Polymorphic: renders a `<span>`, a plain anchor when
 * `href` is set, or a composed element via `render` (e.g. `render={<Link />}`)
 * to wire the app router link at the call site. A link badge takes a focus
 * ring, and the hover wash of its variant and color.
 *
 * @remarks
 * Static leaf: renders in React Server Components. Without `size`, the badge
 * takes the step of the nearest density scope. It reads no context: the kata
 * writes each step in a stepped `density-*` utility of `ui/tailwind.css`. An
 * explicit `size` makes the badge a density scope, so the badge and its
 * children take that step. Prefix and suffix icons size through the stepped
 * icon projection of the badge. Inside a control affix slot, leave `size`
 * unset. The slot is a scope one step below the host control, and the affix
 * compensation constants in `kumi/control/affix` assume that chip. An explicit
 * `size` fixes the chip at one step for each density.
 */
export function Badge({
	variant,
	color,
	size,
	radius,
	className,
	children,
	href,
	render,
	prefix,
	suffix,
	tooltip,
	...props
}: BadgeProps) {
	return (
		<Tooltip content={tooltip}>
			<PolymorphicStatic
				as="span"
				density={size}
				data-has-prefix={dataAttr(!!prefix)}
				data-has-suffix={dataAttr(!!suffix)}
				href={href}
				render={render}
				className={cn(
					k({ variant, color, radius, interactive: href !== undefined }).base,
					className,
				)}
				{...props}
				// The affix of a control selects the anchor to fit a chip, so it comes
				// after the spread (CONVENTIONS.md §3.9).
				data-slot="badge"
			>
				{prefix}
				{children}
				{suffix}
			</PolymorphicStatic>
		</Tooltip>
	)
}
