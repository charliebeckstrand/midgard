import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/description-list'

/** Props for {@link DescriptionTerm}: native `<dt>` attributes. */
export type DescriptionTermProps = ComponentProps<'dt'>

/**
 * Term cell (`<dt>`) for a `<DescriptionList>` term/details pair. Carries text styling only;
 * the parent `<DescriptionList>` projects the orientation layout onto it. It wraps its children
 * in one `div`, which aligns to the first baseline of the row.
 *
 * @remarks
 * Static leaf with no client boundary: renders in React Server Components.
 */
export function DescriptionTerm({ className, children, ...props }: DescriptionTermProps) {
	return (
		<dt data-slot="dl-term" className={cn(k().term, className)} {...props}>
			<div className={k().content}>{children}</div>
		</dt>
	)
}
