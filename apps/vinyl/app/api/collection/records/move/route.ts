import { moveRecords } from '@/server/discogs-edits'
import { answerWrite, readFolderId, readRefs } from '@/server/routes'

/** Moves `records` to the folder `folderId`, or out of any. */
export function POST(request: Request) {
	return answerWrite(request, async (account, { records, folderId }) =>
		moveRecords(account, readRefs(records), readFolderId(folderId)),
	)
}
