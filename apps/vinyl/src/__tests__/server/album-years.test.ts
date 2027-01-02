import { beforeEach, expect, it, vi } from 'vitest'
import { readAlbumYears } from '../../server/discogs-catalog'

const request = vi.fn(async () => Response.json({ year: 1969 }))

beforeEach(() => void vi.stubGlobal('fetch', request.mockClear()))

it('leaves half of the requests of a minute free, also when the reads start together', async () => {
	const ids = Array.from({ length: 30 }, (_, at) => `${at + 1}`)

	const years = await readAlbumYears({ pool: 'user:ada', authorize: () => undefined }, ids)

	expect(Object.keys(years)).toHaveLength(25)

	expect(request).toHaveBeenCalledTimes(25)
})
