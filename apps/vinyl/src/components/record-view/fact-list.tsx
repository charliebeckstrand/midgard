import type { CSSProperties, ReactNode } from 'react'
import { cn } from 'ui/core'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'

/** A term and its value. */
export type Fact = [term: string, value: ReactNode]

/**
 * The place of stars that the user can press in a narrow list: under their term,
 * across the two columns. The targets of five stars take 233 px, and beside a
 * term, the panel cuts the last one in a list of less than 333 px. On a phone of
 * 390 px, the list has 342 px in the drawer of a record, and less in the search.
 */
const STARS_UNDER_TERM = [
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:pb-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:border-t-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:pt-1',
]

/** Props for {@link FactList}. */
export type FactListProps = {
	facts: readonly Fact[]
	/** Whether the terms take less width, for an album of the catalog. It has no long term, and its choice of the pressing needs the space. */
	shortTerms: boolean
	/** The space on each side of a divider, in pixels. With none, it is that of the list. */
	pad?: number
}

/** The facts in rows. The terms have one width, so the lists on each side of a divider line up. */
export function FactList({ facts, shortTerms, pad }: FactListProps) {
	return (
		<div className="@container">
			<DescriptionList
				orientation="horizontal"
				className={cn(
					shortTerms
						? 'grid-cols-[--spacing(22)_minmax(0,1fr)]'
						: 'grid-cols-[--spacing(26)_minmax(0,1fr)]',
					STARS_UNDER_TERM,
				)}
				style={pad === undefined ? undefined : ({ '--ui-pair-y': `${pad}px` } as CSSProperties)}
			>
				{facts.map(([term, value]) => [
					<DescriptionTerm key={term}>{term}</DescriptionTerm>,
					<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
				])}
			</DescriptionList>
		</div>
	)
}
