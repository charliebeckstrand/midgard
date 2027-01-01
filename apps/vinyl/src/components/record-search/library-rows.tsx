'use client'

import { Globe } from 'lucide-react'
import {
	CommandPaletteItem,
	CommandPaletteItems,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { Icon } from 'ui/icon'
import { useHeldRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { recordYear } from '../../utilities/record-sort'
import { searchRecords } from '../../utilities/search-records'
import { SearchNote } from './search-note'
import { SearchResult } from './search-result'

/** Props of {@link LibraryRows}. */
export type LibraryRowsProps = {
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

/**
 * The rows of a search of the collection. The browser has the records, so they
 * change at each key, with no request. Each record shows until the reader types.
 */
export function LibraryRows({ onPick, onReach, onSearchAll }: LibraryRowsProps) {
	const text = useCommandPaletteDeferredQuery()

	const held = useHeldRecords()

	if (held === undefined) return <SearchNote title="Loading your records" />

	const records = searchRecords(held, text)

	if (records.length > 0) {
		return (
			<CommandPaletteItems items={records} getKey={(record) => record.id}>
				{(record) => (
					<SearchResult
						record={record}
						year={recordYear(record)}
						cover={record.cover}
						onReach={() => onReach(record.id)}
						onPick={(thumbnail) => onPick(record.id, thumbnail)}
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
