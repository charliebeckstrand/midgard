'use client'

import { QueryObserver, useQueryClient } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { albumSearchQuery } from '../../queries/catalog-queries'
import { useHeldRecord } from '../../queries/records-queries'
import type { Album } from '../../types'
import { BarcodeScanner } from '../barcode-scanner'
import { RecordSearch } from '../record-search'
import { ReleaseViewer } from '../release-viewer'
import { AddedCard } from './added-card'
import type { FinderSearch, FinderView } from './context'

/** Props for {@link FinderPanels}. */
export type FinderPanelsProps = {
	view: FinderView
	onViewChange: Dispatch<SetStateAction<FinderView>>
	search: FinderSearch
	onSearchChange: Dispatch<SetStateAction<FinderSearch>>
	/** Opens the search on a text, which is empty by default. */
	onSearch: (text?: string) => void
}

/**
 * The search, the scanner, and the album viewer. A pick opens over the results. A scan that
 * matches one album opens it over the scanner. A close goes back to the camera for the next
 * sleeve, and so does an add, which shows the record in a card over the camera. Any other scan
 * goes on in the search, which tells what happened.
 */
export function FinderPanels({
	view,
	onViewChange,
	search,
	onSearchChange,
	onSearch,
}: FinderPanelsProps) {
	const client = useQueryClient()

	const { openRecord } = useCollectionAddress()

	/** The album that the last scan matched. */
	const [scanned, setScanned] = useState<Album | null>(null)

	const [finding, setFinding] = useState(false)

	const [addedId, setAddedId] = useState<string | null>(null)

	const visit = useRef<AbortController>(null)

	// One visit to the scanner. The camera still reads while the scanner slides out,
	// so the end of the visit refuses a later barcode. It also drops the lookup of
	// the last one and the album that it matched, which must not open over the page or the search.
	useEffect(() => {
		if (view !== 'scan') return

		const current = new AbortController()

		visit.current = current

		return () => {
			current.abort()

			setFinding(false)

			setAddedId(null)

			setScanned(null)
		}
	}, [view])

	const findBarcode = async (barcode: string) => {
		const current = visit.current

		if (current === null || current.signal.aborted) return

		setFinding(true)

		// The search tries again and tells that the catalog is busy, so the scan does not.
		const query = { ...albumSearchQuery(barcode), retry: false }

		// The last observer to leave stops the lookup. The search can still need it.
		const leave = new QueryObserver(client, query).subscribe(() => {})

		current.signal.addEventListener('abort', leave, { once: true })

		const albums = await client.fetchQuery(query).catch(() => [])

		if (current.signal.aborted) return

		current.signal.removeEventListener('abort', leave)

		leave()

		setFinding(false)

		const [album] = albums

		if (album && albums.length === 1) setScanned(album)
		else onSearch(barcode)
	}

	// A press can still close a part that slides out. The close then leaves the view alone,
	// because another part is open by then.
	const close = (part: FinderView) => onViewChange((prev) => (prev === part ? null : prev))

	const { album, recordId } = search

	const record = useHeldRecord(recordId)

	const change = (next: Partial<FinderSearch>) => onSearchChange((prev) => ({ ...prev, ...next }))

	const searching = view === 'search'

	const closeAlbum = () => {
		if (scanned) setScanned(null)
		else change({ album: undefined, recordId: undefined, editing: undefined, thumbnail: undefined })
	}

	const leave = () => {
		closeAlbum()

		onViewChange(null)
	}

	return (
		<>
			<RecordSearch
				open={searching}
				onOpenChange={(open) => (open ? onSearch() : close('search'))}
				scope={search.scope}
				onScopeChange={(scope) => change({ scope })}
				query={search.query}
				onQueryChange={(query) => change({ query })}
				asked={search.asked}
				onAsk={(asked) => change({ asked })}
				onPick={(album, thumbnail) => change({ album, thumbnail })}
				onPickRecord={(recordId, thumbnail) => change({ recordId, thumbnail })}
				onScan={() => onViewChange('scan')}
			/>

			<BarcodeScanner
				open={view === 'scan'}
				onOpenChange={(open) => open || close('scan')}
				finding={finding}
				paused={scanned !== null}
				onScan={findBarcode}
			>
				<AddedCard id={addedId} />
			</BarcodeScanner>

			<ReleaseViewer
				album={searching ? album : (scanned ?? undefined)}
				scanned={!!scanned}
				record={searching ? record : undefined}
				origin={searching ? { thumbnail: search.thumbnail } : undefined}
				onClose={closeAlbum}
				editing={search.editing}
				onEditingChange={(editing) => change({ editing })}
				onAdded={
					scanned
						? (record) => {
								if (visit.current?.signal.aborted) return

								setAddedId(record.id)

								setScanned(null)
							}
						: undefined
				}
				onOpenRecord={(id) => {
					if (searching) change({ album: undefined, recordId: id, thumbnail: undefined })
					else {
						leave()

						openRecord(id)
					}
				}}
				onLeave={leave}
			/>
		</>
	)
}
