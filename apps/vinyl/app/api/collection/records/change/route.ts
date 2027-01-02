import { changeRecord } from '@/server/discogs-edits'
import { answerWrite, readChange, readRef } from '@/server/routes'

/** Writes the fields of `change` to `record`. */
export function POST(request: Request) {
	return answerWrite(request, async (account, { record, change }) =>
		changeRecord(account, readRef(record), readChange(change)),
	)
}
