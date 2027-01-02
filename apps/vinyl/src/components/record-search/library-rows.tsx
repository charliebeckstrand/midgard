'use client'

import { Globe } from 'lucide-react'
import { CommandPaletteItem, CommandPaletteItems, CommandPaletteLabel } from 'ui/command-palette'
import { Icon } from 'ui/icon'
import { useHeldRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { distinctColors } from '../../utilities/distinct-colors'
import { recordYear } from '../../utilities/record-sort'
import { searchRecords } from '../../utilities/search-records'
import { SearchNote } from './search-note'
import { SearchResult } from './search-result'

/** Props of {@link LibraryRows}. */
export type LibraryRowsProps = {
	/** The text in the field. */
	query: string
	/** The text whose records show. */
	asked: string
	/** Fires with the id of the record that the reader picks. */
	onPick: (id: string, thumbnail?: HTMLImageElement) => void
	/** Fires with the id of the record that the mouse comes to. */
	onReach: (id: string) => void
	/** Goes on with the same text in the catalog. The search stays open. Leave it out where the reader cannot search the catalog. */
	onSearchAll?: () => void
}

/** Why the search has no row. */
function missingText(held: readonly VinylRecord[], isOwn: boolean): string {
	if (held.length === 0) return 'No records yet.'

	return isOwn ? 'Not in your collection.' : 'No records found.'
}

/** The records that match the text. The browser has them, so a search makes no request. */
function RecordRows({ query, asked, onPick, onReach, onSearchAll }: LibraryRowsProps) {
	const held = useHeldRecords()

	if (held === undefined) return <SearchNote title="Loading your records" />

	const records = searchRecords(held, asked)

	if (records.length > 0) {
		const colors = distinctColors(held)

		return (
			<CommandPaletteItems items={records} getKey={(record) => record.id}>
				{(record) => (
					<SearchResult
						record={record}
						color={colors.get(record.id)}
						year={recordYear(record)}
						cover={record.cover}
						onReach={() => onReach(record.id)}
						onPick={(thumbnail) => {
							// Enter in the middle of the text would open a record of the last text. The row
							// is not disabled, because the whole list would then dim at each letter.
							if (query.trim() === asked) onPick(record.id, thumbnail)
						}}
					/>
				)}
			</CommandPaletteItems>
		)
	}

	return (
		<>
			<SearchNote title={missingText(held, onSearchAll !== undefined)} />

			{onSearchAll && (
				<CommandPaletteItem closeOnAction={false} onAction={onSearchAll}>
					<Icon icon={<Globe />} />

					<CommandPaletteLabel>Search all records</CommandPaletteLabel>
				</CommandPaletteItem>
			)}
		</>
	)
}

/** What the search shows for the collection: nothing until the reader stops typing, and then the records. */
export function LibraryRows(props: LibraryRowsProps) {
	return props.asked !== '' && <RecordRows {...props} />
}
