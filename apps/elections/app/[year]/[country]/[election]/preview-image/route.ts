import type { ElectionParams } from '@/server/params'
import { readElection } from '@/server/params'
import { electionImage } from '@/server/preview-image'

/** The picture of the link preview of an election. */
export async function GET(_request: Request, { params }: { params: Promise<ElectionParams> }) {
	return electionImage(await readElection(params))
}
