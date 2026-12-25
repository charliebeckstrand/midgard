import type { StateOfficeParams } from '@/server/params'
import { readStateOffice } from '@/server/params'
import { stateOfficeImage } from '@/server/preview-image'

/** The picture of the link preview of an office in a state. */
export async function GET(_request: Request, { params }: { params: Promise<StateOfficeParams> }) {
	const { state, contest } = await readStateOffice(params)

	return stateOfficeImage(contest, state)
}
