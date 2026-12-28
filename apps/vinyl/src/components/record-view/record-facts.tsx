'use client'

import type { ReactNode } from 'react'
import { Collapse, CollapsePanel } from 'ui/collapse'
import { cn } from 'ui/core'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { useHydrated, useMediaQuery } from 'ui/hooks'
import { Divider } from 'ui/structure/divider'
import { Stack } from 'ui/structure/stack'
import type { VinylRecord } from '../../types'
import { GRADES } from '../../utilities/grades'
import {
	countryName,
	formatDiscs,
	formatGenres,
	releaseDateFormat,
} from '../../utilities/pressing-text'
import { Price } from '../price'
import { MoreToggle } from './more-toggle'

/** A term and its value. */
type Fact = [term: string, value: ReactNode]

/** The facts that a phone shows before the reader asks for more. The tracks are under them. */
const FIRST_FACTS = 4

/** The format of a day that the user picked. It is a UTC midnight, so each zone shows the same day. */
const DAY_FORMAT = { dateStyle: 'medium', timeZone: 'UTC' } satisfies Intl.DateTimeFormatOptions

/**
 * The place of stars that the user can press in a narrow list: under their term,
 * across the two columns. The targets of five stars take 233 px, and beside a
 * term, the drawer cuts the last one in a list of less than 333 px. A phone of
 * 390 px has a list of 342 px.
 */
const STARS_UNDER_TERM = [
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:pb-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:col-span-full',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:border-t-0',
	'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:pt-1',
]

/** The facts in rows. The terms have one width, so the lists on each side of a divider line up. */
function FactList({ facts }: { facts: readonly Fact[] }) {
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

/** Props for {@link RecordFacts}. */
export type RecordFactsProps = {
	/** A record of the collection, or a pressing of the catalog in the same form. */
	record: Pick<
		VinylRecord,
		| 'color'
		| 'mediaCondition'
		| 'sleeveCondition'
		| 'price'
		| 'purchasedOn'
		| 'store'
		| 'releasedOn'
		| 'country'
		| 'label'
		| 'catalogNumber'
		| 'format'
		| 'discs'
		| 'pressing'
		| 'notes'
	> & { genres?: readonly string[] }
	/** The folder of a record of the collection. */
	folder?: ReactNode
	/** The stars of a record of the collection. */
	rating?: ReactNode
}

/**
 * The facts of a record: the color of the vinyl first, then the folder and the copy of the user,
 * then the pressing, the rating, and the notes last.
 * A phone shows the first facts, and the others open under them, so the tracks
 * stay near the top. A wide screen has the tracks beside the facts, and shows
 * each fact. The server does not know the screen, so it renders both forms, and
 * the CSS shows one of them.
 */
export function RecordFacts({ record, folder, rating }: RecordFactsProps) {
	const isWide = useMediaQuery('(min-width: 48rem)')

	const hydrated = useHydrated()

	const { mediaCondition, sleeveCondition, price, purchasedOn, releasedOn, genres } = record

	const all: Fact[] = [
		['Color', record.color],
		['Folder', folder],
		['Record', mediaCondition && GRADES[mediaCondition]],
		['Sleeve', sleeveCondition && GRADES[sleeveCondition]],
		['Price', price && <Price price={price} />],
		['Purchased', purchasedOn && <DateTime value={purchasedOn} format={DAY_FORMAT} />],
		['Store', record.store],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(record.country)],
		['Label', record.label],
		['Number', record.catalogNumber],
		['Format', formatDiscs(record.format, record.discs)],
		['Genres', genres && formatGenres(genres)],
		['Rating', rating],
		['Note', record.pressing],
		['Your notes', record.notes],
	]

	const facts = all.filter(([, value]) => value)

	if (facts.length <= FIRST_FACTS) return <FactList facts={facts} />

	return (
		<>
			{(isWide || !hydrated) && (
				<div className="max-md:hidden">
					<FactList facts={facts} />
				</div>
			)}

			{!isWide && (
				<Collapse className="md:hidden">
					<FactList facts={facts.slice(0, FIRST_FACTS)} />

					<CollapsePanel>
						<Stack gap="md" className="pt-3">
							<Divider />

							<FactList facts={facts.slice(FIRST_FACTS)} />
						</Stack>
					</CollapsePanel>

					<MoreToggle className="mt-4" />
				</Collapse>
			)}
		</>
	)
}
