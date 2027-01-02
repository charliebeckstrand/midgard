import type { NextRequest } from 'next/server'
import { readAlbumYears } from '@/server/discogs-catalog'
import { answerOwner } from '@/server/routes'
import { ALBUMS_LIMIT } from '@/utilities/albums-limit'
import { isAlbumId } from '@/utilities/is-id'

/** The years of the albums `?album=`, by their ids. It leaves out each album that Discogs has no room for now. */
export function GET(request: NextRequest) {
	const ids = request.nextUrl.searchParams.getAll('album').filter(isAlbumId)

	return answerOwner((account) => readAlbumYears(account, ids.slice(0, ALBUMS_LIMIT)))
}
