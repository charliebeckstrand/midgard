import { refreshFolders } from '@/server/collection'
import { createFolder } from '@/server/discogs-edits'
import { answerOwner, answerWrite, readFolderName } from '@/server/routes'

/** Each folder of the collection, by name. */
export function GET() {
	return answerOwner(refreshFolders)
}

/** Adds a folder with no record, and gives it. */
export function POST(request: Request) {
	return answerWrite(request, async (account, { name }) =>
		createFolder(account, readFolderName(name)),
	)
}
