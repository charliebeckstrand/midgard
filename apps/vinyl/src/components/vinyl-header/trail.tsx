'use client'

import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Link } from 'ui/link'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldRecords } from '../../queries/records-queries'
import { artistName } from '../../utilities/artist-credit'

/**
 * The trail of the page: `Vinyl` with each record, and `Vinyl › Radiohead` with
 * those of one artist. It has the name of the artist only once the records load.
 * A trail that does not fit gives way from the left, so a long name shows as
 * `… › Godspeed You! Black Emperor`, as in the other apps.
 */
export function Trail() {
	const { artistId, showAll } = useCollectionAddress()

	const held = useHeldRecords() ?? []

	const page = artistId === null ? undefined : artistName(artistId, held)

	return (
		<>
			<h1 className="sr-only">{page ?? 'Vinyl'}</h1>

			<Breadcrumb collapse>
				<BreadcrumbList className="text-xl/8">
					{page === undefined ? (
						<BreadcrumbItem>
							<BreadcrumbLink current className="font-semibold">
								Vinyl
							</BreadcrumbLink>
						</BreadcrumbItem>
					) : (
						<>
							<BreadcrumbItem>
								<BreadcrumbLink
									href="/"
									render={<Link href="/" />}
									onClick={inPlaceClick(showAll)}
									className="font-semibold"
								>
									Vinyl
								</BreadcrumbLink>
							</BreadcrumbItem>

							<BreadcrumbSeparator />

							<BreadcrumbItem>
								<BreadcrumbLink current className="font-semibold">
									{page}
								</BreadcrumbLink>
							</BreadcrumbItem>
						</>
					)}
				</BreadcrumbList>
			</Breadcrumb>
		</>
	)
}
