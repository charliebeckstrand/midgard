'use client'

import type { ReactNode } from 'react'
import { createContext, use } from 'react'
import type { Seed } from 'shared/queries'
import type { VinylFolder, VinylRecord } from '../types'

/** The lists that the page read on the server. */
type ServerLists = {
	records: Seed<VinylRecord[]>
	folders: Seed<VinylFolder[]>
}

const ServerListsContext = createContext<ServerLists | undefined>(undefined)

/**
 * The lists that the page read on the server, for the server render and the
 * hydration of a component outside the collection. The cache has no list then,
 * because the header renders before the collection fills it.
 */
export function useServerLists(): ServerLists | undefined {
	return use(ServerListsContext)
}

/** Props for {@link ServerListsProvider}. */
export type ServerListsProviderProps = ServerLists & { children: ReactNode }

/** Gives the lists of the page to its header, so that the first paint has the name of the folder or of the artist. */
export function ServerListsProvider({ records, folders, children }: ServerListsProviderProps) {
	return <ServerListsContext value={{ records, folders }}>{children}</ServerListsContext>
}
