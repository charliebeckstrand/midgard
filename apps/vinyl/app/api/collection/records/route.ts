import { refreshRecords } from '@/server/collection'
import { addRecord } from '@/server/discogs-edits'
import { answerOwner, answerWrite, readFolderId, readId } from '@/server/routes'

/** Each record of the collection, the newest first. */
export function GET() {
	return answerOwner(refreshRecords)
}

/** Adds the pressing `releaseId` to the folder `folderId`, or to none, and gives the `id` of the new record. */
export function POST(request: Request) {
	return answerWrite(request, async (account, { releaseId, folderId }) => ({
		id: await addRecord(account, readId(releaseId), readFolderId(folderId)),
	}))
}
