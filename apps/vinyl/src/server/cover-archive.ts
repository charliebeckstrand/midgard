import { cacheLife } from 'next/cache'
import type { CatalogCover } from '../types'
import type { ThumbnailSize } from '../utilities/cover-url'

/** The covers of the releases of MusicBrainz. */
const COVER_ART_ARCHIVE = 'https://coverartarchive.org'

/** The time that the check for a cover can take, in milliseconds. */
const TIMEOUT_MS = 10_000

/** Whether the archive has the picture of a cover. It redirects to the picture, or answers `404`. */
async function hasCover({ kind, id }: CatalogCover): Promise<boolean> {
	'use cache'

	cacheLife('days')

	const response = await fetch(`${COVER_ART_ARCHIVE}/${kind}/${id}/front`, {
		method: 'HEAD',
		redirect: 'manual',
		signal: AbortSignal.timeout(TIMEOUT_MS),
	})

	if (response.status === 404) return false

	if (response.status >= 400) throw new Error(`The cover archive answered ${response.status}.`)

	return true
}

/** The time that a picture can take, with its body, in milliseconds. The archive is often slow, and the reader sees the rest of the page while it waits. */
const PICTURE_TIMEOUT_MS = 30_000

/** Asks the archive for a small copy of a cover. The archive redirects to the server that has it. */
export function requestThumbnail(
	{ kind, id }: CatalogCover,
	size: ThumbnailSize,
): Promise<Response> {
	return fetch(`${COVER_ART_ARCHIVE}/${kind}/${id}/front-${size}`, {
		signal: AbortSignal.timeout(PICTURE_TIMEOUT_MS),
	})
}

/** The first of `covers` that the archive has, or `undefined` for none. */
export async function findCover(
	covers: readonly CatalogCover[],
): Promise<CatalogCover | undefined> {
	for (const cover of covers) {
		if (await hasCover(cover)) return cover
	}

	return undefined
}
