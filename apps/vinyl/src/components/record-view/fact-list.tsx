import type { ReactNode } from 'react'
import { cn } from 'ui/core'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'

/** A term and its value. */
export type Fact = [term: string, value: ReactNode]

/**
 * The place of stars that the user can press in a narrow list: under their term,
 * across the two columns. The targets of five stars take 233 px, and beside a
 * term, the panel cuts the last one in a list of less than 333 px.
 */
const STARS_UNDER_TERM = [
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:pb-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:border-t-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:pt-1',
]

/** The terms line up at every width. */
export function FactList({ facts }: { facts: readonly Fact[] }) {
	return (
		<div className="@container">
			<DescriptionList
				orientation="horizontal"
				className={cn('grid-cols-[--spacing(26)_minmax(0,1fr)]', STARS_UNDER_TERM)}
			>
				{facts.map(([term, value]) => [
					<DescriptionTerm key={term}>{term}</DescriptionTerm>,
					<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
				])}
			</DescriptionList>
		</div>
	)
}
