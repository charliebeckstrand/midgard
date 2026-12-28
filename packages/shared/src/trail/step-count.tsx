import type { ReactNode } from 'react'

/** Props for {@link StepCount}. */
export type StepCountProps = {
	/** How many items the step has. The label shows alone without it. */
	count?: number
	/** The label of the step. */
	children: ReactNode
}

/**
 * The label of a step, and its count after it, such as `Living room (3)`. The
 * count is not a part of the label, so a label that gives way clips before the
 * count: `Living r… (3)`.
 */
export function StepCount({ count, children }: StepCountProps) {
	if (count === undefined) return children

	return (
		<span className="inline-flex min-w-0 max-w-full">
			{children}

			{/* The space is in the text, so the name of a button has it too. */}
			<span className="shrink-0 whitespace-pre font-semibold">{` (${count})`}</span>
		</span>
	)
}
