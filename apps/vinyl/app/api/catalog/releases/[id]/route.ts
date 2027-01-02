import { getRelease } from '@/server/discogs-catalog'
import { answerOwner, mustWait } from '@/server/routes'
import { isId } from '@/utilities/is-id'

/** One pressing with its tracks, its genres, and its cover. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	return answerOwner(async (account) => {
		if (mustWait(request, account)) return undefined

		return isId(id) ? getRelease(account, id) : null
	})
}
