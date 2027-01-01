'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import { DateTime } from 'ui/date-time'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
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
import type { Fact } from './fact-list'
import { FactList } from './fact-list'

/** A button shows the color details in parentheses or square brackets, also on a touch screen. */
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
	/** The folder of a record of the collection. */
	folder?: ReactNode
	/** The stars of a record of the collection. */
	rating?: ReactNode
}

/** All known facts of a record or a pressing, in reading order. */
export function RecordFacts({ record, folder, rating }: RecordFactsProps) {
	const { mediaCondition, sleeveCondition, releasedOn, genres } = record

	const genreText = genres && (formatGenres(genres) || 'Unknown')

	const facts: Fact[] = [
		['Folder', folder],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(record.country)],
		['Label', record.label],
		['Genres', genreText],
		['Rating', rating],
		['Record', mediaCondition && GRADES[mediaCondition]],
		['Sleeve', sleeveCondition && GRADES[sleeveCondition]],
		['Number', record.catalogNumber],
		['Format', formatDiscs(record.format, record.discs)],
		['Color', record.color && <Color>{record.color}</Color>],

		['Note', record.pressing],
		['Your notes', record.notes],
	]

	return <FactList facts={facts.filter(([, value]) => value)} />
}
