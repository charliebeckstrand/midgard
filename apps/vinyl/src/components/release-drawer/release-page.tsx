'use client'

import type { Album } from '../../types'
import { SearchReturnContext } from '../album-panel'
import { ReleasePanel } from './release-panel'

/** Props for {@link ReleasePage}. */
export type ReleasePageProps = {
	/** The album that the reader picked. */
	album: Album
	/** Goes back to the results. */
	onReturn: () => void
	/** Fires when the reader goes to the records of an artist, which are on the page. */
	onLeave: () => void
}

/** An album of the catalog in the search, which adds a pressing of it to the collection. */
export function ReleasePage({ album, onReturn, onLeave }: ReleasePageProps) {
	return (
		<SearchReturnContext value={onReturn}>
			<ReleasePanel album={album} onLeave={onLeave} />
		</SearchReturnContext>
	)
}
