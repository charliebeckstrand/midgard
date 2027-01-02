import { readSharedCollection } from '@/server/collection'
import { getRelease } from '@/server/discogs-catalog'
import { readServerAccount } from '@/server/discogs-collection'
import { answer, mustWait } from '@/server/routes'

/**
 * The tracks of one record of a shared collection. It needs no session. The
 * collection names the release, and not the reader, so the path does not open
 * the rest of the catalog.
 */
export async function GET(
	request: Request,
	{ params }: { params: Promise<{ id: string; recordId: string }> },
) {
	const { id, recordId } = await params

	return answer(async () => {
		const account = await readServerAccount()

		if (mustWait(request, account)) return undefined

		const shared = await readSharedCollection(id)

		const record = shared?.records.find((one) => one.id === recordId)

		const release = record && (await getRelease(account, record.releaseId))

		return release?.tracks ?? null
	})
}
