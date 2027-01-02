'use client'

import type { ReactNode } from 'react'
import { DateTime } from 'ui/date-time'
import type { VinylRecord } from '../../types'
import { GRADES } from '../../utilities/grades'
import {
	countryName,
	formatDiscs,
	formatGenres,
	releaseDateFormat,
} from '../../utilities/pressing-text'
import { pressingYear } from '../../utilities/record-sort'
import type { Fact } from './fact-list'
import { FactList } from './fact-list'

/** Props for {@link RecordFacts}. */
export type RecordFactsProps = {
	/** A record of the collection, or a pressing of the catalog in the same form. */
	record: Pick<
		VinylRecord,
		| 'color'
		| 'mediaCondition'
		| 'sleeveCondition'
		| 'releasedOn'
		| 'albumYear'
		| 'country'
		| 'label'
		| 'catalogNumber'
		| 'format'
		| 'pressing'
		| 'notes'
	> & { discs?: number; genres?: readonly string[] }
	/** The folder of a record of the collection. */
	folder?: ReactNode
}

/** All known facts of a record or a pressing, in reading order. */
export function RecordFacts({ record, folder }: RecordFactsProps) {
	const { mediaCondition, sleeveCondition, releasedOn, albumYear, genres } = record

	const genreText = genres && (formatGenres(genres) || 'Unknown')

	const facts: Fact[] = [
		['Folder', folder],
		// One year is enough for the first pressing.
		['First released', albumYear !== pressingYear(record) && albumYear],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(record.country)],
		['Label', record.label],
		['Genres', genreText],
		['Record', mediaCondition && GRADES[mediaCondition]],
		['Sleeve', sleeveCondition && GRADES[sleeveCondition]],
		['Number', record.catalogNumber],
		['Format', formatDiscs(record.format, record.discs)],
		['Color', record.color],
		['Note', record.pressing],
		['Your notes', record.notes],
	]

	return <FactList facts={facts.filter(([, value]) => value)} />
}
