import { readFolders } from '@/server/discogs-collection'
import { createFolder } from '@/server/discogs-edits'
import { answerOwner, answerWrite, readFolderName } from '@/server/routes'

/** Each folder of the collection, by name. */
export function GET() {
	return answerOwner(readFolders)
}

/** Adds a folder with no record, and gives it. */
export function POST(request: Request) {
	return answerWrite(request, async ({ name }) => createFolder(readFolderName(name)))
}
