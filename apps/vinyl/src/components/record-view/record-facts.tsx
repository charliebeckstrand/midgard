'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import { Collapse, CollapsePanel } from 'ui/collapse'
import { DateTime } from 'ui/date-time'
import { useHydrated, useMediaQuery } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import type { VinylRecord } from '../../types'
import { MIN_SPREAD } from '../../utilities/fitting-rows'
import { GRADES } from '../../utilities/grades'
import {
	countryName,
	formatDiscs,
	formatGenres,
	releaseDateFormat,
	splitColor,
} from '../../utilities/pressing-text'
import { CoverFacts } from './cover-facts'
import type { Fact, FactListProps } from './fact-list'
import { FactList } from './fact-list'
import { MoreToggle } from './more-toggle'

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
 * a button for the others. A tablet lines the list up with the cover. The server does not know the screen, so it renders
 * both forms, and the CSS shows one of them.
 *
 * The first facts have the same place in the tree with and without others. The
 * others can come and go while the choice of the pressing is open, and it then
 * stays open and keeps the focus.
 */
function FactForms({ isWide, first, others, shortTerms }: FactFormsProps) {
	const hydrated = useHydrated()

	const isTablet = useMediaQuery('(min-width: 48rem) and (max-width: 63.99rem)')

	const all = [...first, ...others]

	if (isTablet) return <CoverFacts facts={all} shortTerms={shortTerms} />

	return (
		<>
			{(isWide || !hydrated) && (
				<div className="max-md:hidden">
					{/* A tablet shows this list until it hydrates. When all the facts fit, each has its place beside the cover already. */}
					<FactList facts={all} shortTerms={shortTerms} square={all.length >= MIN_SPREAD} />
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
	 * format. A phone and a tablet have their row from the start, with "Unknown" until they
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
 * others. One other fact shows with the first ones. A tablet has the cover beside
 * the facts, and shows those that fit. A wide screen has the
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

	// Only a wide screen has room under the facts, so a row that comes later moves nothing there.
	const hasRoom = useMediaQuery('(min-width: 64rem)')

	const noGenres = hasRoom ? undefined : 'Unknown'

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
