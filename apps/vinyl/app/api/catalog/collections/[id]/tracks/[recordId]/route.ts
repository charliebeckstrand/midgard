import { answerSharedTracks } from '@/server/catalog-route'

/** The tracks that the catalog has for one record of a shared collection. Anyone with the link can read them. */
export function GET(
	_request: Request,
	{ params }: { params: Promise<{ id: string; recordId: string }> },
) {
	return answerSharedTracks(params)
}
