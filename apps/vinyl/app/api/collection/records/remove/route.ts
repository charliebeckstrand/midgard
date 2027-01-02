import { removeRecords } from '@/server/discogs-edits'
import { answerWrite, readRefs } from '@/server/routes'

/** Removes `records` from the collection. */
export function POST(request: Request) {
	return answerWrite(request, async (account, { records }) =>
		removeRecords(account, readRefs(records)),
	)
}
