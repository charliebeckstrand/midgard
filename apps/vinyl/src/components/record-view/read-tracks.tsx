'use client'

import { useRef } from 'react'
import { Button } from 'ui/button'
import { Text } from 'ui/text'
import type { TracksRead } from '../../queries/tracks-queries'
import type { RecordSide } from '../../utilities/record-sides'
import { LoadingGrid } from '../loading-grid'
import { RecordTracks } from './record-tracks'

/**
 * The loader of the tracks. It centers on its line, so its row has the height of
 * one line of text. A text that takes its place is then at the same height.
 */
function TracksLoading() {
	return <LoadingGrid label="Loading tracks" className="align-middle" />
}

/** On a phone, a text that takes the place of the tracks has the space of a track above the next heading. */
const MESSAGE = 'not-lightbox-beside:pb-2.5'

/** Props for {@link ReadTracks}. */
type ReadTracksProps = TracksRead & {
	/** The sides of the record that shows. */
	sides: readonly RecordSide[]
}

/** The tracks of one record of a read, or why they do not show, with the way to read them again. */
export function ReadTracks(read: ReadTracksProps) {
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
function TracksState({ tracks, sides, isError, failureCount, retry }: ReadTracksProps) {
	if (tracks !== undefined) {
		// With no text, the loader would go and leave nothing under the heading.
		return tracks.length === 0 ? (
			<Text tone="muted" className={MESSAGE}>
				No tracks listed.
			</Text>
		) : (
			<RecordTracks sides={sides} />
		)
	}

	if (failureCount > 0) {
		return (
			<Text tone="muted" role="status" className={MESSAGE}>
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
