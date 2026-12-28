'use client'

import type { ReactNode } from 'react'
import { createContext, use } from 'react'

const SharedContext = createContext<string | undefined>(undefined)

/**
 * The id of the collection that the page at `/collection/{id}` shares, or
 * `undefined` on the page of the user. A shared page only reads: it has no
 * action that changes the collection or adds to it, also for its owner.
 */
export function useSharedId(): string | undefined {
	return use(SharedContext)
}

/** Props for {@link SharedCollectionProvider}. */
export type SharedCollectionProviderProps = {
	/** The id of the collection. */
	id: string
	children: ReactNode
}

/** Shows the shared collection `id` to its children, in the place of that of the user. */
export function SharedCollectionProvider({ id, children }: SharedCollectionProviderProps) {
	return <SharedContext value={id}>{children}</SharedContext>
}
