import { getRelease } from '@/server/discogs-catalog'
import { answerOwner } from '@/server/routes'
import { isId } from '@/utilities/is-id'

/** One pressing with its tracks, its genres, and its cover. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	return answerOwner(async () => (isId(id) ? getRelease(id) : null))
}
