import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { PolymorphicStatic } from '../../primitives/polymorphic'
import type { HeadingLevel, scale } from '../../recipes/kata/heading'
import { k } from '../../recipes/kata/heading'

export type { HeadingLevel }

/** Props for {@link Heading}: `level`, the density `size` step, plus native heading attributes. */
export type HeadingProps = {
	/**
	 * The heading level. It selects the element, `h1` to `h6`, and sets the font
	 * weight and the natural size at `md`.
	 *
	 * @defaultValue 1
	 */
	level?: HeadingLevel
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the heading a density scope. The level sets the natural size
	 * at `md`, and each step moves it one rung of the type scale.
	 */
	size?: ScaleStep<typeof scale>
} & ComponentProps<'h1'>

/**
 * A heading, rendered as `h1` to `h6` by `level`. Weight tracks the level. The
 * font size is the natural size of the level, moved one rung for each step away
 * from `md`. The heading takes the step of the nearest density scope, and an
 * explicit `size` makes the heading a density scope. Static leaf: renders in
 * React Server Components. Compose `<HeadingSkeleton>` in the loading tree for
 * a placeholder.
 */
export function Heading({ level = 1, size, className, children, ...props }: HeadingProps) {
	return (
		<PolymorphicStatic
			as={`h${level}`}
			data-slot="heading"
			density={size}
			className={cn(k({ level }).base, k.ramp[level], className)}
			{...props}
		>
			{children}
		</PolymorphicStatic>
	)
}
