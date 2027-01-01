'use client'

import type { ComponentType, ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import { useIntentLoad, useKeybindings } from 'ui/hooks'
import { useToast } from 'ui/toast'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album } from '../../types'
import type { SearchScope } from '../record-search'
import type { FinderPanelsProps } from './finder-panels'

/** The search, as the page holds it. */
export type FinderSearch = {
	/** Where the search looks. Each open starts with the collection, if it has a record. */
	scope: SearchScope
	/** The text in the field. */
	query: string
	/** The text whose rows show: what the field had when the reader last stopped typing. */
	asked: string
	/** The album of the catalog that shows over the results. */
	album?: Album
	/** The id of the record of the collection that shows over the results. */
	recordId?: string
	/** The form that edits this record is open. */
	editing?: boolean
	/** Only the chosen row supplies the thumbnail, also when two copies share the cover. */
	thumbnail?: HTMLImageElement
}

/** The part of the finder that is open. */
export type FinderView = 'search' | 'scan' | null

/** What a button needs to open the search or the scanner. */
export type RecordFinderContextValue = {
	openSearch: () => void
	openScan: () => void
	/** Loads the code of the finder, for a pointer or a focus on a button. */
	preload: () => void
}

const [RecordFinderContext, useRecordFinder] = createContext<RecordFinderContextValue>(
	'RecordFinder',
	{ error: 'useRecordFinder must be used within <RecordFinderProvider>' },
)

/** The props of a button that opens the search or the scanner, and loads its code before the press. */
export function useFinderPress(part: 'openSearch' | 'openScan') {
	const { preload, [part]: open } = useRecordFinder()

	return { onPointerEnter: preload, onPointerDown: preload, onFocus: preload, onClick: open }
}

/** The code of the finder. */
type Panels = { FinderPanels: ComponentType<FinderPanelsProps> }

/**
 * Loads the search, the scanner, and the viewer of an album. The page loads
 * them in idle time after the hydration, so the first paint does not wait for
 * them and the first open does not either.
 */
const loadPanels = (): Promise<Panels> => import('./finder-panels')

/** Loads the search of a shared page, without the code of the scanner and of the part that adds a record. */
const loadSharedPanels = (): Promise<Panels> => import('./shared-panels')

/**
 * Finds a record: the search, which also shows what the reader picks, the
 * scanner, and the viewer of the album that a scan matches. The header and an
 * empty collection both open them, so the state lives above the two.
 *
 * @remarks ⌘K or Ctrl+K opens the search, as in Places. This component holds the shortcut until the
 * search loads, and then the search holds it.
 */
export function RecordFinderProvider({ children }: { children: ReactNode }) {
	const { toast } = useToast()

	const [view, setView] = useState<FinderView>(null)

	const [search, setSearch] = useState<FinderSearch>({ scope: 'library', query: '', asked: '' })

	const isEmpty = useHeldRecords()?.length === 0

	const {
		module: panels,
		request,
		preload,
	} = useIntentLoad(useSharedId() !== undefined ? loadSharedPanels : loadPanels)

	// A text comes from a scan, which looks for a record to add.
	const showSearch = (text = '') => {
		setSearch({ scope: text || isEmpty ? 'all' : 'library', query: text, asked: text })

		setView('search')
	}

	const openSearch = () =>
		request(
			() => showSearch(),
			() => toast({ severity: 'error', title: "Couldn't open search." }),
		)

	const openScan = () =>
		request(
			() => setView('scan'),
			() => toast({ severity: 'error', title: "Couldn't open the scanner." }),
		)

	useKeybindings(
		{
			'$mod+KeyK': (event) => {
				event.preventDefault()

				openSearch()
			},
		},
		{ enabled: panels === undefined },
	)

	return (
		<RecordFinderContext value={{ openSearch, openScan, preload }}>
			{children}

			{panels && (
				<panels.FinderPanels
					view={view}
					onViewChange={setView}
					search={search}
					onSearchChange={setSearch}
					onSearch={showSearch}
				/>
			)}
		</RecordFinderContext>
	)
}
