import type { GridColumn } from 'ui/modules/grid'
import type { VinylFolder, VinylRecord } from '../types'
import { folderName } from './folders'
import { FORMATS } from './formats'
import { GRADES } from './grades'
import { countryName, formatGenres } from './pressing-text'
import { recordYear } from './record-sort'

/** A column of the file: its title, and its value for a record. */
function field(
	title: string,
	value: (record: VinylRecord) => string | number | undefined,
): GridColumn<VinylRecord> {
	return { id: title, title, value }
}

/**
 * The columns of an exported file. It has each field that the user can read or
 * edit, also those that the Grid hides, because the file is a copy of the
 * collection. A price is a number with its currency in the next column, so that
 * a sheet can add the prices. A country, a size, and a grade have the name that
 * the app shows and not their code, because a person reads the file. The last
 * two columns hold the id of the release in MusicBrainz and in Discogs, which
 * tell the exact pressing.
 *
 * @remarks An import reads this file too (see `readCollectionFile`).
 */
export function exportColumns(folders: readonly VinylFolder[]): GridColumn<VinylRecord>[] {
	return [
		field('Title', ({ title }) => title),
		field('Artist', ({ artist }) => artist),
		field('Year', recordYear),
		field('Released', ({ releasedOn }) => releasedOn),
		field('Country', ({ country }) => countryName(country)),
		field('Label', ({ label }) => label),
		field('Number', ({ catalogNumber }) => catalogNumber),
		field('Barcode', ({ barcode }) => barcode),
		field('Format', ({ format }) => format && FORMATS[format]),
		field('Discs', ({ discs }) => discs),
		field('Color', ({ color }) => color),
		field('Note', ({ pressing }) => pressing),
		field('Genres', ({ genres }) => formatGenres(genres)),
		field('Folder', ({ folderId }) => folderName(folderId, folders)),
		field('Record condition', ({ mediaCondition }) => mediaCondition && GRADES[mediaCondition]),
		field('Sleeve condition', ({ sleeveCondition }) => sleeveCondition && GRADES[sleeveCondition]),
		field('Purchased', ({ purchasedOn }) => purchasedOn),
		field('Price', ({ price }) => price?.amount),
		field('Currency', ({ price }) => price?.currency),
		field('Store', ({ store }) => store),
		field('Rating', ({ rating }) => rating || undefined),
		field('Your notes', ({ notes }) => notes),
		field('Date added', ({ createdAt }) => createdAt),
		field('MusicBrainz release', ({ releaseId }) => releaseId),
		field('Discogs release', ({ discogsId }) => discogsId),
	]
}
