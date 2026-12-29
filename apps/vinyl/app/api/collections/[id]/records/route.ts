import { readSharedCollection } from '@/server/collection'
import { answer } from '@/server/routes'

/** The records of a shared collection. It needs no session. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	return answer(async () => (await readSharedCollection(id))?.records ?? null)
}
