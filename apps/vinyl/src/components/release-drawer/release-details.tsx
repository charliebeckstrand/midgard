'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { DateTime } from 'ui/date-time'
import { DescriptionDetails, DescriptionList, DescriptionTerm } from 'ui/description-list'
import { Heading } from 'ui/heading'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Loading } from 'ui/loading'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useAlbum, useRelease } from '../../queries/catalog-queries'
import type { Album, CatalogCover, Pressing, Release, Track } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import {
	countryName,
	formatDiscs,
	formatGenres,
	formatLength,
	pressingNote,
	releaseDateFormat,
	sortPressings,
} from '../../utilities/pressing-text'
import { readVinylLook } from '../../utilities/vinyl-look'
import { PressingField } from './pressing-field'

/** The width and the height of the large copy of a cover, in px. */
const COVER_SIZE = 1200

/** The cover, which opens in the viewer. */
function ReleaseCover({ cover, title }: { cover: CatalogCover; title: string }) {
	return (
		<Lightbox
			photos={[
				{
					src: coverUrl(cover, COVER_SIZE),
					thumbnail: coverUrl(cover, 500),
					original: coverUrl(cover),
					alt: `Cover of ${title}`,
					width: COVER_SIZE,
					height: COVER_SIZE,
				},
			]}
			aria-label="Cover"
			closable
		>
			<LightboxTrigger className="aspect-square w-full" />
		</Lightbox>
	)
}

/** What the catalog tells about a pressing. */
function ReleaseFacts({ pressing, release }: { pressing: Pressing; release?: Release }) {
	const { releasedOn } = pressing

	const facts: [string, ReactNode][] = [
		[readVinylLook(pressing.note) ? 'Color' : 'Note', pressingNote(pressing)],
		[
			'Released',
			releasedOn && <DateTime value={releasedOn} format={releaseDateFormat(releasedOn)} />,
		],
		['Country', countryName(pressing.country)],
		['Label', pressing.label],
		['Number', pressing.catalogNumber],
		['Format', formatDiscs(pressing.format, release?.discs)],
		['Genres', release && formatGenres(release.genres)],
	]

	return (
		<DescriptionList orientation="horizontal">
			{facts.map(
				([term, value]) =>
					value && [
						<DescriptionTerm key={term}>{term}</DescriptionTerm>,
						<DescriptionDetails key={`${term}-value`}>{value}</DescriptionDetails>,
					],
			)}
		</DescriptionList>
	)
}

/** The tracks with the position that the label prints, and their length. */
function TrackList({ tracks }: { tracks: readonly Track[] }) {
	return (
		<ol>
			{tracks.map((track) => (
				<li key={`${track.position} ${track.title}`} className="py-1">
					<Flex gap="md" align="baseline">
						<Text as="span" tone="muted" className="min-w-6 shrink-0 tabular-nums">
							{track.position}
						</Text>

						<Text as="span" className="min-w-0 grow">
							{track.title}
						</Text>

						{track.seconds === undefined ? null : (
							<Text as="span" tone="muted" className="shrink-0 tabular-nums">
								{formatLength(track.seconds)}
							</Text>
						)}
					</Flex>
				</li>
			))}
		</ol>
	)
}

/** The tracks of a pressing, or why they do not show. */
function ReleaseTracks({ query }: { query: ReturnType<typeof useRelease> }) {
	if (query.data) {
		return query.data.tracks.length === 0 ? null : (
			<Stack gap="md">
				<Heading level={3} className="text-base/6">
					Tracks
				</Heading>

				<TrackList key={query.data.id} tracks={query.data.tracks} />
			</Stack>
		)
	}

	if (query.failureCount > 0) {
		return (
			<Text tone="muted" role="status">
				{query.isError ? "Couldn't load the tracks." : 'MusicBrainz is busy. Trying again.'}
			</Text>
		)
	}

	return <Loading label="Loading tracks" />
}

/** The pressings of two reads of one album. The catalog gives the first 100, which can leave out a match. */
function joinPressings(...albums: Album[]): Pressing[] {
	const pressings = albums.flatMap((album) => album.pressings)

	return [...new Map(pressings.map((pressing) => [pressing.id, pressing])).values()]
}

/** Props for {@link ReleaseDetails}. */
export type ReleaseDetailsProps = {
	/** The album, with the pressings that the search or the scan matched. */
	album: Album
	/** Whether a scan opened the album. */
	scanned: boolean
}

/**
 * One pressing of an album: its cover, the choice of the pressing, its facts,
 * and its tracks. The search can match only some pressings of the album, so the
 * full list loads after the pressing. A pressing that the search matched is the
 * first choice: a catalog number or a barcode names it. Of these, one from the
 * country of the reader comes first.
 */
export function ReleaseDetails({ album, scanned }: ReleaseDetailsProps) {
	// A language such as `en` names no region, so its most likely one stands in.
	const { region } = new Intl.Locale(navigator.language).maximize()

	const matches = sortPressings(album.pressings, region)

	const [chosen, setChosen] = useState<string>()

	const id = chosen ?? matches[0]?.id ?? ''

	const sameBarcode = scanned && matches.length > 1

	const release = useRelease(id)

	const full = useAlbum(album.id, !sameBarcode && release.isSuccess)

	const pressings =
		full.data && !sameBarcode ? sortPressings(joinPressings(full.data, album), region) : matches

	const pressing = pressings.find((one) => one.id === id)

	return (
		<Columns columns={{ initial: 1, md: 3 }} gap="xl" align="start">
			<ReleaseCover
				// The cover of the album shows until the pressing tells whether it has its own.
				cover={release.data?.cover ?? { kind: 'release-group', id: album.id }}
				title={album.title}
			/>

			{pressing && (
				<Stack gap="lg">
					<PressingField
						pressings={pressings}
						value={pressing}
						onValueChange={setChosen}
						sameBarcode={sameBarcode}
					/>

					<ReleaseFacts pressing={pressing} release={release.data} />
				</Stack>
			)}

			<ReleaseTracks query={release} />
		</Columns>
	)
}
