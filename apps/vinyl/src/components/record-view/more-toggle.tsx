'use client'

import { CollapseIndicator, CollapseTrigger, useCollapseContext } from 'ui/collapse'

/** The button that shows the rest of a list, and its text is what the next press does. */
export function MoreToggle({ className }: { className?: string }) {
	const { open } = useCollapseContext()

	return (
		<CollapseTrigger className={className}>
			{open ? 'Show less' : 'Show more'}
			<CollapseIndicator />
		</CollapseTrigger>
	)
}
