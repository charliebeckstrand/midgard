'use client'

import { Text } from 'ui/text'
import { useRelease } from '../../queries/catalog-queries'
import type { TracksRead } from '../../queries/tracks-queries'
import { LoadingGrid } from '../loading-grid'
import { RecordTracks } from './record-tracks'

/**
 * The loader of the tracks. It centers on its line, so its row has the height of
 * one line of text. A text that takes its place is then at the same height.
 */
function TracksLoading() {
	return <LoadingGrid label="Loading tracks" className="align-middle" />
}

/** The tracks that a read gives, or why they do not show. */
export function ReadTracks({ tracks, isError, failureCount }: TracksRead) {
	if (tracks !== undefined) {
		// With no text, the loader would go and leave nothing under the heading.
		return tracks.length === 0 ? (
			<Text tone="muted">No tracks listed.</Text>
		) : (
			<RecordTracks tracks={tracks} />
		)
	}

	if (failureCount > 0) {
		return (
			<Text tone="muted" role="status">
				{isError ? "Couldn't load the tracks." : 'Discogs is busy. Trying again.'}
			</Text>
		)
	}

	return <TracksLoading />
}

/** The tracks of the pressing `releaseId` of the catalog, or why they do not show. */
export function CatalogTracks({ releaseId }: { releaseId?: string }) {
	const { data, isError, failureCount } = useRelease(releaseId)

	return <ReadTracks tracks={data?.tracks} isError={isError} failureCount={failureCount} />
}
