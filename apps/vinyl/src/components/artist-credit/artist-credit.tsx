'use client'

import { inPlaceClick } from 'shared/in-place-click'
import { Link } from 'ui/link'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldRecords } from '../../queries/records-queries'
import type { RecordArtist } from '../../types'
import { artistName, splitCredit } from '../../utilities/artist-credit'

/** Props for {@link ArtistCredit}. */
export type ArtistCreditProps = {
	/** The credit of the record, such as `Queen & David Bowie`. */
	artist: string
	/** The artists that the credit names. A record that has no match in the catalog has none, and then the credit is text. */
	artists?: readonly RecordArtist[]
	/** Fires when the reader follows the link of an artist in place. */
	onFollow?: () => void
}

/**
 * The credit of a record. The name of each artist that the collection holds is a
 * link to the records of that artist. An artist with no record there is text,
 * because the link would show an empty page.
 */
export function ArtistCredit({ artist, artists, onFollow }: ArtistCreditProps) {
	const { artistHref, showArtist } = useCollectionAddress()

	const held = useHeldRecords() ?? []

	return splitCredit(artist, artists).map(({ at, text, artist: named }) =>
		named !== undefined && artistName(named.id, held) !== undefined ? (
			<Link
				key={at}
				href={artistHref(named.id)}
				onClick={inPlaceClick(() => {
					showArtist(named.id)

					onFollow?.()
				})}
				className="hover:underline"
			>
				{text}
			</Link>
		) : (
			<span key={at}>{text}</span>
		),
	)
}
