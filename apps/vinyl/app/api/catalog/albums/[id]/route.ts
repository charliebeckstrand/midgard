import { getAlbum } from '@/server/discogs-catalog'
import { answerOwner } from '@/server/routes'
import { isAlbumId } from '@/utilities/is-id'

/** One album with its vinyl pressings, 100 at most. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	return answerOwner(async (account) => (isAlbumId(id) ? getAlbum(account, id) : null))
}
