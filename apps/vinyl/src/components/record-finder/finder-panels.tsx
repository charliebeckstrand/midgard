'use client'

import { useQueryClient } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { albumSearchQuery } from '../../queries/catalog-queries'
import { BarcodeScanner } from '../barcode-scanner'
import { RecordSearch } from '../record-search'
import type { PickedAlbum } from '../release-drawer'
import { ReleaseDrawer } from '../release-drawer'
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
 * The search, the scanner, and the drawer of an album. A scan that matches one
 * album opens it over the scanner. A close goes back to the camera for the next sleeve, and so does
 * an add, which shows the record in a card over the camera. Any other scan goes
 * on in the search, which tells what happened.
 */
export function FinderPanels({
	view,
	onViewChange,
	search,
	onSearchChange,
	onSearch,
}: FinderPanelsProps) {
	const client = useQueryClient()

	const [picked, setPicked] = useState<PickedAlbum | null>(null)

	const [finding, setFinding] = useState(false)

	const [addedId, setAddedId] = useState<string | null>(null)

	const { openRecord } = useCollectionAddress()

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
		const albums = await client
			.fetchQuery({ ...albumSearchQuery(barcode), retry: false })
			.catch(() => [])

		if (current.signal.aborted) return

		setFinding(false)

		const [album] = albums

		if (album && albums.length === 1) setPicked({ album, scanned: true })
		else onSearch(barcode)
	}

	// A pick of the scanner in the search opens the scanner, and then the search
	// closes. So a close leaves the view alone when another part is open by then.
	const close = (part: FinderView) => onViewChange((prev) => (prev === part ? null : prev))

	return (
		<>
			<RecordSearch
				open={view === 'search'}
				onOpenChange={(open) => (open ? onSearch() : close('search'))}
				scope={search.scope}
				onScopeChange={(scope) => onSearchChange((prev) => ({ ...prev, scope }))}
				query={search.query}
				onQueryChange={(query) => onSearchChange((prev) => ({ ...prev, query }))}
				asked={search.asked}
				onAsk={(asked) => onSearchChange((prev) => ({ ...prev, asked }))}
				onPick={(album) => setPicked({ album, scanned: false })}
				onPickRecord={openRecord}
				onScan={() => onViewChange('scan')}
			/>

			<BarcodeScanner
				open={view === 'scan'}
				onOpenChange={(open) => open || close('scan')}
				finding={finding}
				paused={picked !== null}
				onScan={findBarcode}
				onSearch={() => onSearch()}
			>
				<AddedCard id={addedId} />
			</BarcodeScanner>

			<ReleaseDrawer
				picked={picked}
				onClose={() => setPicked(null)}
				onAdded={(record) => {
					// The drawer keeps its add while it slides out, also after the artist link
					// ended the visit to the scanner.
					if (!picked?.scanned || visit.current?.signal.aborted) return

					setAddedId(record.id)

					setPicked(null)
				}}
				onLeave={() => {
					setPicked(null)

					onViewChange(null)
				}}
			/>
		</>
	)
}
