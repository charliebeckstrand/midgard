import type { NextRequest } from 'next/server'
import { answerRecordTracks } from '@/server/catalog-route'

/** The tracks that the catalog has for one record of the user. */
export function GET(request: NextRequest) {
	return answerRecordTracks(request)
}
