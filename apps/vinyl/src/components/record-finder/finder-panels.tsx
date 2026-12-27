'use client'

import { useQueryClient } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { useRef, useState } from 'react'
import { albumSearchQuery } from '../../queries/catalog-queries'
import { BarcodeScanner } from '../barcode-scanner'
import { RecordSearch } from '../record-search'
import type { PickedAlbum } from '../release-drawer'
import { ReleaseDrawer } from '../release-drawer'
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
 * The search, the scanner, and the drawer of a record. A scan that matches one
 * album opens it over the scanner, so a close goes back to the camera for the
 * next sleeve. Any other scan goes on in the search, which tells what happened.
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

	const lookup = useRef<AbortController>(null)

	const findBarcode = async (barcode: string) => {
		const current = new AbortController()

		lookup.current = current

		setFinding(true)

		// The search tries again and tells that the catalog is busy, so the scan does not.
		const albums = await client
			.fetchQuery({ ...albumSearchQuery(barcode), retry: false })
			.then((found) => found.albums)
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

	// The answer of a lookup that the reader left must not open its record later.
	const leaveScan = () => {
		lookup.current?.abort()

		setFinding(false)
	}

	const startSearch = () => {
		leaveScan()

		onSearch()
	}

	return (
		<>
			<RecordSearch
				open={view === 'search'}
				onOpenChange={(open) => (open ? startSearch() : close('search'))}
				query={search.query}
				onQueryChange={(query) => onSearchChange((prev) => ({ ...prev, query }))}
				asked={search.asked}
				onAsk={(asked) => onSearchChange((prev) => ({ ...prev, asked }))}
				onPick={(album) => setPicked({ album, scanned: false })}
				onScan={() => onViewChange('scan')}
			/>

			<BarcodeScanner
				open={view === 'scan'}
				onOpenChange={(open) => {
					if (open) return

					leaveScan()

					close('scan')
				}}
				finding={finding}
				paused={picked !== null}
				onScan={findBarcode}
				onSearch={startSearch}
			/>

			<ReleaseDrawer picked={picked} onClose={() => setPicked(null)} />
		</>
	)
}
