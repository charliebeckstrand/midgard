import { removeFolder, renameFolder } from '@/server/discogs-edits'
import { answerWrite, readFolderName, readId } from '@/server/routes'

type Context = { params: Promise<{ id: string }> }

/** Gives a folder a new name. */
export async function PUT(request: Request, { params }: Context) {
	const { id } = await params

	return answerWrite(request, async ({ name }) =>
		renameFolder({ id: readId(id), name: readFolderName(name) }),
	)
}

/** Removes a folder that has no record. */
export async function DELETE(request: Request, { params }: Context) {
	const { id } = await params

	return answerWrite(request, async () => removeFolder(readId(id)))
}
