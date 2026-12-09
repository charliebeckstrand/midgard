import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/card'
import { k } from '../../recipes/kata/card'
import type { BoxProps } from '../../structure/box'
import { Box } from '../../structure/box'

/** Props for {@link Card}: Box surface props (radius and padding follow the step) plus the `size` step. */
export type CardProps = BoxProps<
	'radius' | 'p' | 'px' | 'py' | 'density' | 'bg' | 'outline' | 'data-slot'
> & {
	/**
	 * Background surface token.
	 * @defaultValue 'none'
	 */
	bg?: BoxProps['bg']
	/**
	 * Outline. `true` uses the default weight. Pass `'subtle'` or `'strong'` to
	 * pick a different weight.
	 * @defaultValue true
	 */
	outline?: BoxProps['outline']
	/**
	 * The density step of the card's own padding, its sections, and its radius.
	 * Omit it to take the step of the nearest density scope. A step makes the
	 * card a density scope, so its children take the step too.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Overrides the `data-slot` attribute.
	 *
	 * @defaultValue 'card'
	 */
	'data-slot'?: string
}

/**
 * A surface with an outline and padding. It is built on Box. Renders in React
 * Server Components, because the card never reads context. The frame, the
 * header, and the footer write each step in a stepped `density-*` utility, so
 * they take the step of the nearest density scope. An explicit `size` makes the
 * card a density scope through Box `density`. Its sections, its static leaves,
 * and its size-aware client children (Button, Input, …) then take that step.
 *
 * The frame owns the outer padding for every child, bare or structural. A
 * section pads only an inner edge that it shares with a sibling (header below,
 * footer above). With no body, the header owns the edge that it shares with
 * the footer. Padding therefore has a single source on each edge.
 *
 * The card sets the default text color. Its content therefore reads the same on
 * the page and in a surface that mutes its text, such as the body of a dialog
 * or a drawer. A card that is a link (`href`) takes the focus
 * ring of a control on a keyboard focus.
 *
 * The card clips its overflow, but it is not a scroll container. Thus in a flex
 * row or a grid track, the card is at least as wide as its widest word, as is
 * any other box. To let a card become narrower than a long token, such as a
 * hash or a URL, give it `min-w-0`. The body then breaks the token.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function Card({
	size,
	bg = 'none',
	outline = true,
	className,
	children,
	...props
}: CardProps) {
	return (
		<Box
			data-slot="card"
			density={size}
			bg={bg}
			outline={outline}
			className={cn(k().base, className)}
			{...props}
		>
			{children}
		</Box>
	)
}
