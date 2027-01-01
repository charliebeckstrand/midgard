'use client'

import { useRef } from 'react'
import { Button } from 'ui/button'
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

/** The tracks that a read gives, or why they do not show, with the way to read them again. */
export function ReadTracks(read: TracksRead) {
	const box = useRef<HTMLDivElement>(null)

	return (
		<div ref={box} tabIndex={-1} className="outline-none">
			<TracksState
				{...read}
				retry={() => {
					// The button goes away when the read starts.
					box.current?.focus({ preventScroll: true })

					read.retry()
				}}
			/>
		</div>
	)
}

/** One of the states of the read: the tracks, the loader, or the reason that there are none. */
function TracksState({ tracks, isError, failureCount, retry }: TracksRead) {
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
				{isError ? "Couldn't load the tracks. " : 'Discogs is busy. Trying again.'}
				{isError && (
					<Button type="button" variant="flush" onClick={retry}>
						Retry
					</Button>
				)}
			</Text>
		)
	}

	return <TracksLoading />
}

/** The tracks of the pressing `releaseId` of the catalog, or why they do not show. */
export function CatalogTracks({ releaseId }: { releaseId?: string }) {
	const { data, isError, failureCount, refetch } = useRelease(releaseId)

	return (
		<ReadTracks
			tracks={data?.tracks}
			isError={isError}
			failureCount={failureCount}
			retry={() => void refetch()}
		/>
	)
}
