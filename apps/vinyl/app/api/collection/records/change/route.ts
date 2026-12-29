import { changeRecord } from '@/server/discogs-edits'
import { answerWrite, readChange, readRef } from '@/server/routes'

/** Writes the fields of `change` to `record`. */
export function POST(request: Request) {
	return answerWrite(request, async ({ record, change }) =>
		changeRecord(readRef(record), readChange(change)),
	)
}
