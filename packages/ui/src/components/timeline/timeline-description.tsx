import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/timeline'

/** Props for {@link TimelineDescription}. The `<p>` takes the rest. */
export type TimelineDescriptionProps = ComponentProps<'p'>

/**
 * Supporting body copy of a `<TimelineItem>`, rendered as a `<p>`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function TimelineDescription({ className, children, ...props }: TimelineDescriptionProps) {
	return (
		<p data-slot="timeline-description" {...props} className={cn(k().description, className)}>
			{children}
		</p>
	)
}
