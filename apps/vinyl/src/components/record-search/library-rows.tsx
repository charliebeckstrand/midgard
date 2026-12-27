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
import { searchRecords } from '../../utilities/search-records'
import { SearchNote } from './search-note'
import { SearchResult } from './search-result'

/** Props of {@link LibraryRows}. */
export type LibraryRowsProps = {
	/** Fires with the id of the record that the reader picks. */
	onPick: (id: string) => void
	/** Goes on with the same text in the catalog. The search stays open. */
	onSearchAll: () => void
}

/**
 * The rows of a search of the collection. The browser has the records, so they
 * change at each key, with no request. Each record shows until the reader types.
 */
export function LibraryRows({ onPick, onSearchAll }: LibraryRowsProps) {
	const text = useCommandPaletteDeferredQuery()

	const held = useHeldRecords()

	if (held === undefined) return <SearchNote title="Loading your records" />

	const records = searchRecords(held, text)

	if (records.length > 0) {
		return (
			<CommandPaletteItems items={records} getKey={(record) => record.id}>
				{(record) => (
					<SearchResult record={record} cover={record.cover} onPick={() => onPick(record.id)} />
				)}
			</CommandPaletteItems>
		)
	}

	return (
		<>
			<SearchNote title={held.length === 0 ? 'No records yet.' : 'Not in your collection.'} />

			<CommandPaletteItem closeOnAction={false} onAction={onSearchAll}>
				<Icon icon={<Globe />} />

				<CommandPaletteLabel>Search all records</CommandPaletteLabel>
			</CommandPaletteItem>
		</>
	)
}
