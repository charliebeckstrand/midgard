import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { DescriptionListVariant } from '../../recipes/kata/description-list'
import { k } from '../../recipes/kata/description-list'
import type { Orientation } from '../../types/orientation'
import type { Responsive } from '../../utilities/responsive'
import { adaptive } from '../../utilities/responsive'

/** The default `orientation` of {@link DescriptionList}: vertical on a compact viewport, horizontal from medium. */
export const DESCRIPTION_LIST_ORIENTATION = adaptive({
	compact: 'vertical',
	medium: 'horizontal',
}) satisfies Responsive<Orientation>

/** Variant axes for {@link DescriptionList}: the `variant` and the term/details `orientation`. */
export type DescriptionListVariants = {
	/**
	 * The look of the pairs: `separated` draws a hairline divider between two
	 * pairs and pads each pair on each side of it, and `plain` has no divider.
	 * @defaultValue 'separated'
	 */
	variant?: DescriptionListVariant
	/**
	 * The layout of each term and its details: `horizontal` puts the term beside
	 * its details, and `vertical` puts the term above them. A per-breakpoint map
	 * sets the layout from each breakpoint, mobile-first. A single value sets it
	 * at each width.
	 * @defaultValue {@link DESCRIPTION_LIST_ORIENTATION}
	 */
	orientation?: Responsive<Orientation>
}

/** Props for {@link DescriptionList}: the `variant` and `orientation` axes plus native `<dl>` attributes. */
export type DescriptionListProps = DescriptionListVariants & ComponentProps<'dl'>

/**
 * A list of terms, each with its details. It renders a `<dl>` of
 * `<DescriptionTerm>` and `<DescriptionDetails>` pairs. Lays out `horizontal`
 * (terms beside details) or `vertical` (terms above details). By default it is
 * vertical below the `sm` breakpoint and horizontal from it. It owns every
 * orientation-varying style, and projects it onto direct `dt` / `dd` children,
 * so term and details stay context-free.
 *
 * A `separated` list draws a hairline divider between two pairs, so each term
 * reads with its details. A `plain` list has no divider. A horizontal term
 * column takes the width of its longest term, to at most half the list or
 * 12rem. The term and its details align to one baseline, also when the details
 * hold a badge.
 *
 * The text and the block padding of each cell take the step of the nearest
 * density scope. At `md` the text is `text-sm`, and the details have `pt-1`
 * under their term. A `separated` pair has `py-3` on each side of its divider,
 * and a `plain` pair after the first has `pt-4` above it. The padding is the
 * same in each orientation. The list pads no outer edge, so the gap of its
 * parent is the only space above and below it.
 *
 * @remarks
 * Static leaf with no client boundary: renders in React Server Components. CSS
 * picks the layout at each breakpoint, so the first paint has the final layout.
 * Projection targets only direct children: wrapping `dt`/`dd` in intermediate
 * elements bypasses the layout.
 */
export function DescriptionList({
	variant = 'separated',
	orientation = DESCRIPTION_LIST_ORIENTATION,
	className,
	...props
}: DescriptionListProps) {
	return (
		<dl
			data-slot="dl"
			data-variant={variant}
			data-orientation={typeof orientation === 'string' ? orientation : undefined}
			className={cn(k({ variant, orientation }).base, className)}
			{...props}
		/>
	)
}
