import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/description-list'

/** Props for {@link DescriptionDetails}: native `<dd>` attributes. */
export type DescriptionDetailsProps = ComponentProps<'dd'>

/**
 * Details cell (`<dd>`) for a `<DescriptionList>` term/details pair. Carries text styling only;
 * the parent `<DescriptionList>` projects the orientation layout onto it. It wraps its children
 * in one `div`, which aligns to the first baseline of the row.
 *
 * @remarks
 * Static leaf with no client boundary: renders in React Server Components.
 */
export function DescriptionDetails({ className, children, ...props }: DescriptionDetailsProps) {
	return (
		<dd className={cn(k().details, className)} {...props} data-slot="dl-details">
			<div className={k().content}>{children}</div>
		</dd>
	)
}
