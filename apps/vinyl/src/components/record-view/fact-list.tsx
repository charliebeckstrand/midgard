import type { ReactNode } from 'react'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'

/** A term and its value. */
export type Fact = [term: string, value: ReactNode]

/** The terms line up at every width. */
export function FactList({ facts }: { facts: readonly Fact[] }) {
	return (
		<DescriptionList orientation="horizontal" className="grid-cols-[--spacing(26)_minmax(0,1fr)]">
			{facts.map(([term, value]) => [
				<DescriptionTerm key={term}>{term}</DescriptionTerm>,
				<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
			])}
		</DescriptionList>
	)
}
