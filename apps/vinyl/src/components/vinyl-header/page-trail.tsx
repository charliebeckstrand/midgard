'use client'

import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldRecords } from '../../queries/records-queries'
import { artistName } from '../../utilities/artist-credit'
import { Trail } from '../trail'

/**
 * The trail of the page: `Vinyl` with each record, and `Vinyl › Radiohead` with
 * those of one artist. It has the name of the artist only once the records load.
 */
export function PageTrail() {
	const { artistId, showAll } = useCollectionAddress()

	const held = useHeldRecords() ?? []

	const page = artistId === null ? undefined : artistName(artistId, held)

	return (
		<>
			<h1 className="sr-only">{page ?? 'Vinyl'}</h1>

			<Trail
				className="text-xl/8"
				steps={
					page === undefined
						? [{ label: 'Vinyl' }]
						: [{ label: 'Vinyl', link: { href: '/', onPick: showAll } }, { label: page }]
				}
			/>
		</>
	)
}
