'use client'

import type { ReactNode } from 'react'
import { createContext, use } from 'react'

const ServerSettingsContext = createContext<string | undefined>(undefined)

/** The value of the settings cookie in the request, for the server render and the hydration. */
export function useServerSettings(): string | undefined {
	return use(ServerSettingsContext)
}

/** Props for {@link CollectionSettingsProvider}. */
export type CollectionSettingsProviderProps = {
	/** The value of the settings cookie in the request, or `undefined` for none. */
	cookie: string | undefined
	children: ReactNode
}

/** Gives the settings of the request to the page, so that the first paint has them. */
export function CollectionSettingsProvider({ cookie, children }: CollectionSettingsProviderProps) {
	return <ServerSettingsContext value={cookie}>{children}</ServerSettingsContext>
}
