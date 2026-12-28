'use client'

import { Text } from 'ui/text'
import { useAlbumTracks, useRelease } from '../../queries/catalog-queries'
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
				{isError ? "Couldn't load the tracks." : 'MusicBrainz is busy. Trying again.'}
			</Text>
		)
	}

	return <TracksLoading />
}

/** Props for {@link CatalogTracks}. At least one of the ids is present. */
export type CatalogTracksProps = {
	/** The id of the pressing. */
	releaseId?: string
	/** The id of the album. */
	albumId?: string
}

/**
 * The tracks that the catalog has, or why they do not show. They are those of
 * the pressing. With no pressing, or with one that lists none, they are those of
 * the album.
 */
export function CatalogTracks({ releaseId, albumId }: CatalogTracksProps) {
	const release = useRelease(releaseId)

	const ofAlbum = releaseId === undefined || release.data?.tracks.length === 0

	const album = useAlbumTracks(ofAlbum ? (albumId ?? release.data?.albumId) : undefined)

	const { isError, failureCount } = ofAlbum ? album : release

	const tracks = ofAlbum ? album.data : release.data?.tracks

	return <ReadTracks tracks={tracks} isError={isError} failureCount={failureCount} />
}
