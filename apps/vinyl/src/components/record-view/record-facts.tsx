'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import { Collapse, CollapsePanel } from 'ui/collapse'
import { cn } from 'ui/core'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { useHydrated, useMediaQuery } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import type { VinylRecord } from '../../types'
import { GRADES } from '../../utilities/grades'
import {
	countryName,
	formatDiscs,
	formatGenres,
	releaseDateFormat,
	splitColor,
} from '../../utilities/pressing-text'
import { MoreToggle } from './more-toggle'

/** A term and its value. */
type Fact = [term: string, value: ReactNode]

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
type FactListProps = {
	facts: readonly Fact[]
	/** Whether the terms take less width, for an album of the catalog. It has no long term, and its choice of the pressing needs the space. */
	shortTerms: boolean
}

/** The facts in rows. The terms have one width, so the lists on each side of a divider line up. */
function FactList({ facts, shortTerms }: FactListProps) {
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
			>
				{facts.map(([term, value]) => [
					<DescriptionTerm key={term}>{term}</DescriptionTerm>,
					<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
				])}
			</DescriptionList>
		</div>
	)
}

/** Props for {@link FactForms}. */
type FactFormsProps = Pick<FactListProps, 'shortTerms'> & {
	isWide: boolean
	/** The facts that a phone shows at once. */
	first: readonly Fact[]
	/** The facts that a phone shows on request, or none. */
	others: readonly Fact[]
}

/**
 * The form of the facts for the screen: all in one list, or the first ones with
 * a button for the others. The server does not know the screen, so it renders
 * both forms, and the CSS shows one of them.
 *
 * The first facts have the same place in the tree with and without others. The
 * others can come and go while the choice of the pressing is open, and it then
 * stays open and keeps the focus.
 */
function FactForms({ isWide, first, others, shortTerms }: FactFormsProps) {
	const hydrated = useHydrated()

	return (
		<>
			{(isWide || !hydrated) && (
				<div className="max-md:hidden">
					<FactList facts={[...first, ...others]} shortTerms={shortTerms} />
				</div>
			)}

			{!isWide && (
				<Collapse className="md:hidden">
					<FactList facts={first} shortTerms={shortTerms} />

					{others.length > 0 && (
						<>
							<CollapsePanel>
								<Stack gap="md" className="pt-3">
									<Divider />

									<FactList facts={others} shortTerms={shortTerms} />
								</Stack>
							</CollapsePanel>

							<MoreToggle className="mt-4" />
						</>
					)}
				</Collapse>
			)}
		</>
	)
}

/** The note that names the color of the vinyl. A button shows the part of it that was in parentheses, also on a touch screen. */
function Color({ children }: { children: string }) {
	const { name, detail } = splitColor(children)

	if (detail === undefined) return name

	return (
		<Flex as="span" align="center" gap="xs">
			<span className="min-w-0">{name}</span>

			<Tooltip trigger="click">
				<TooltipTrigger>
					<Button type="button" variant="bare" size="sm" aria-label="About this color">
						<Icon icon={<Info />} />
					</Button>
				</TooltipTrigger>

				<TooltipContent>{detail}</TooltipContent>
			</Tooltip>
		</Flex>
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
		| 'releasedOn'
		| 'country'
		| 'label'
		| 'catalogNumber'
		| 'format'
		| 'pressing'
		| 'notes'
	> & { discs?: number; genres?: readonly string[] }
	/** The choice of the pressing, for an album of the catalog. */
	choice?: ReactNode
	/** The folder of a record of the collection. */
	folder?: ReactNode
	/** The stars of a record of the collection. */
	rating?: ReactNode
	/** Whether the record has no stars yet. A phone then has their row under "Show more". */
	unrated?: boolean
	/**
	 * Whether the genres load after the other facts. They then come after the
	 * format. A phone has their row from the start, with "Unknown" until they
	 * load, so they add no row. "Show more" has it when there is one.
	 */
	lateGenres?: boolean
}

/**
 * The facts of a record: the choice of the pressing first, then the folder, the
 * release, the genres, and the rating. After them come the copy of the user, the
 * number, the format, the color of the vinyl, and the notes last.
 * A phone shows the facts up to the rating, and two or more others open under
 * them, so the tracks stay near the top. A rating with no stars is one of the
 * others. One other fact shows with the first ones. A wide screen has the
 * tracks beside the facts, and shows each fact.
 */
export function RecordFacts({
	record,
	choice,
	folder,
	rating,
	unrated = false,
	lateGenres = false,
}: RecordFactsProps) {
	const isWide = useMediaQuery('(min-width: 48rem)')

	const { mediaCondition, sleeveCondition, releasedOn, genres } = record

	const genreText = genres && formatGenres(genres)

	const noGenres = isWide ? undefined : 'Unknown'

	const first: Fact[] = [
		['Pressing', choice],
		['Folder', folder],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(record.country)],
		['Label', record.label],
		['Genres', !lateGenres && genreText],
		['Rating', !unrated && rating],
	]

	const others: Fact[] = [
		// The first of these, so a wide screen has the rating after the genres in each case.
		['Rating', unrated && rating],
		['Record', mediaCondition && GRADES[mediaCondition]],
		['Sleeve', sleeveCondition && GRADES[sleeveCondition]],
		['Number', record.catalogNumber],
		['Format', formatDiscs(record.format, record.discs)],
		['Color', record.color && <Color>{record.color}</Color>],
		['Genres', lateGenres && (genreText || noGenres)],
		['Note', record.pressing],
		['Your notes', record.notes],
	]

	const known = first.filter(([, value]) => value)

	const more = others.filter(([, value]) => value)

	// A press that shows only one more fact is not worth a toggle, and a toggle alone tells nothing.
	const hasToggle = more.length > 1 && known.length > 0

	return (
		<FactForms
			isWide={isWide}
			first={hasToggle ? known : [...known, ...more]}
			others={hasToggle ? more : []}
			shortTerms={choice !== undefined}
		/>
	)
}
