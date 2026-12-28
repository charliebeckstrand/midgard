'use client'

import { useSyncExternalStore } from 'react'
import { readCookie, writeCookie } from 'ui/core'
import { useSharedId } from '../../hooks/use-shared-id'
import type { CollectionSettings } from '../../utilities/collection-settings'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { NEWEST_FIRST, PRIVATE_KEY } from '../../utilities/record-sort'
import { useServerSettings } from './context'

/** The readers of the settings on this page. A cookie write fires no event, so a write tells them. */
const readers = new Set<() => void>()

function subscribe(reader: () => void): () => void {
	readers.add(reader)

	return () => {
		readers.delete(reader)
	}
}

const readStored = () => readCookie(SETTINGS_COOKIE)

/** Writes the settings of `change`. The other settings stay as the cookie has them. */
function changeSettings(change: Partial<CollectionSettings>) {
	writeCookie(SETTINGS_COOKIE, formatSettings({ ...parseSettings(readStored()), ...change }))

	for (const reader of readers) reader()
}

/**
 * How the collection shows, and how to change it. The cookie is the one store,
 * so a visit after Back has the last change, and not the settings that the
 * server read for the first visit.
 */
export function useCollectionSettings() {
	const server = useServerSettings()

	const stored = useSyncExternalStore(subscribe, readStored, () => server)

	const settings = parseSettings(stored)

	// The cookie is that of the reader's own collection too, so it can hold a sort that a shared page does not have.
	const isPrivateSort = useSharedId() !== undefined && settings.sort.by === PRIVATE_KEY

	return {
		settings: isPrivateSort ? { ...settings, sort: NEWEST_FIRST } : settings,
		changeSettings,
	}
}
