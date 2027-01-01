'use client'

import { QueryObserver, useQueryClient } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { albumSearchQuery } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album } from '../../types'
import { BarcodeScanner } from '../barcode-scanner'
import { RecordPage } from '../record-drawer'
import { RecordSearch } from '../record-search'
import { ReleaseDrawer, ReleasePage } from '../release-drawer'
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
 * The search, the scanner, and the drawer of an album. A pick of the search
 * shows in the search, in the place of the results. A scan that matches one
 * album opens it over the scanner. A close goes back to the camera for the next
 * sleeve, and so does an add, which shows the record in a card over the camera.
 * Any other scan goes on in the search, which tells what happened.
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
	// the last one, whose record must not open over the page or the search.
	useEffect(() => {
		if (view !== 'scan') return

		const current = new AbortController()

		visit.current = current

		return () => {
			current.abort()

			setFinding(false)

			setAddedId(null)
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

	// A pick of the scanner in the search opens the scanner, and then the search
	// closes. So a close leaves the view alone when another part is open by then.
	const close = (part: FinderView) => onViewChange((prev) => (prev === part ? null : prev))

	const { album, recordId } = search

	const record = useHeldRecords()?.find(({ id }) => id === recordId)

	const change = (next: Partial<FinderSearch>) => onSearchChange((prev) => ({ ...prev, ...next }))

	const steps = {
		onReturn: () => change({ album: undefined, recordId: undefined }),
		onLeave: () => onViewChange(null),
	}

	/** Closes the drawer and the scanner under it. */
	const leaveScan = () => {
		setScanned(null)

		onViewChange(null)
	}

	return (
		<>
			<RecordSearch
				open={view === 'search'}
				onOpenChange={(open) => (open ? onSearch() : close('search'))}
				scope={search.scope}
				onScopeChange={(scope) => change({ scope })}
				query={search.query}
				onQueryChange={(query) => change({ query })}
				asked={search.asked}
				onAsk={(asked) => change({ asked })}
				onPick={(album) => change({ album })}
				onPickRecord={(recordId) => change({ recordId })}
				onScan={() => onViewChange('scan')}
				page={
					album ? (
						<ReleasePage
							album={album}
							onOpenRecord={(recordId) => change({ album: undefined, recordId })}
							{...steps}
						/>
					) : (
						record && <RecordPage record={record} {...steps} />
					)
				}
			/>

			<BarcodeScanner
				open={view === 'scan'}
				onOpenChange={(open) => open || close('scan')}
				finding={finding}
				paused={scanned !== null}
				onScan={findBarcode}
				onSearch={() => onSearch()}
			>
				<AddedCard id={addedId} />
			</BarcodeScanner>

			<ReleaseDrawer
				album={scanned}
				onClose={() => setScanned(null)}
				onAdded={(record) => {
					// The drawer keeps its add while it slides out, also after the artist link
					// ended the visit to the scanner.
					if (visit.current?.signal.aborted) return

					setAddedId(record.id)

					setScanned(null)
				}}
				onOpenRecord={(id) => {
					leaveScan()

					openRecord(id)
				}}
				onLeave={leaveScan}
			/>
		</>
	)
}
