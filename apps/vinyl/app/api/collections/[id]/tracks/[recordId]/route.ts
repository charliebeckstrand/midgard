import { readSharedCollection } from '@/server/collection'
import { GUEST } from '@/server/credentials'
import { getRelease } from '@/server/discogs-catalog'
import { answerAnyone, mustWait } from '@/server/routes'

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

	return answerAnyone(async (credential) => {
		// The app reads the collection with its own key, and the tracks with the credential of the reader.
		if (mustWait(request, GUEST) || mustWait(request, credential)) return undefined

		const shared = await readSharedCollection(id)

		const record = shared?.records.find((one) => one.id === recordId)

		const release = record && (await getRelease(credential, record.releaseId))

		return release?.tracks ?? null
	})
}
