import type { RecordChange, RecordRef, VinylFolder } from '../types'
import type { Account } from './account'
import { DiscogsError, askDiscogs } from './discogs-client'
import { collectionPath, copyPath, ratingPath } from './discogs-collection'
import { FIELD_IDS, GRADE_OPTIONS, NO_FOLDER_ID } from './discogs-reader'
import type { Priority } from './request-window'

/** Adds a pressing to a folder, or to none, and gives the id of the new record. */
export async function addRecord(
	account: Account,
	releaseId: string,
	folderId?: string,
): Promise<string> {
	const path = collectionPath(account, `folders/${folderId ?? NO_FOLDER_ID}/releases/${releaseId}`)

	const added = (await askDiscogs(account, path, { method: 'POST' })) as { instance_id: number }

	return String(added.instance_id)
}

/**
 * Removes a rating or a folder. One that is gone is no error, because Discogs has
 * it in one place only. A copy can be in another folder, so its removal does not
 * use this.
 */
async function removeOnly(account: Account, path: string): Promise<void> {
	try {
		await askDiscogs(account, path, { method: 'DELETE' })
	} catch (error) {
		if (!(error instanceof DiscogsError && error.status === 404)) throw error
	}
}

/**
 * Writes the fields of `change`, and no other one. Discogs takes a rating of 0
 * for a record and changes nothing, so the release loses its rating in its place.
 */
export async function changeRecord(
	account: Account,
	ref: RecordRef,
	change: RecordChange,
): Promise<void> {
	const path = copyPath(account, ref)

	const { rating, mediaCondition, sleeveCondition, notes } = change

	if (rating === 0) {
		await removeOnly(account, ratingPath(account, ref.releaseId))
	} else if (rating !== undefined) {
		await askDiscogs(account, path, { method: 'POST', body: { rating } })
	}

	const values = {
		mediaCondition: mediaCondition && GRADE_OPTIONS[mediaCondition],
		sleeveCondition: sleeveCondition && GRADE_OPTIONS[sleeveCondition],
		notes,
	}

	for (const key of Object.keys(FIELD_IDS) as (keyof typeof FIELD_IDS)[]) {
		const value = values[key]

		if (value === undefined) continue

		await askDiscogs(account, `${path}/fields/${FIELD_IDS[key]}`, {
			method: 'POST',
			body: { value },
		})
	}
}

/** The priority of the edits of many records. A reader who opens a record does not wait for the end of the list. */
function listPriority(refs: readonly RecordRef[]): Priority {
	return refs.length > 1 ? 'background' : 'reader'
}

/** Runs `edit` for each record, and fails after the last one ends, so a read of the list after a failure has each edit that worked. */
async function editEach(
	account: Account,
	refs: readonly RecordRef[],
	edit: (path: string, priority: Priority) => Promise<unknown>,
): Promise<void> {
	const priority = listPriority(refs)

	const edits = await Promise.allSettled(
		refs.map(async (ref) => edit(copyPath(account, ref), priority)),
	)

	const failed = edits.find(({ status }) => status === 'rejected')

	if (failed?.status === 'rejected') throw failed.reason
}

/** Moves records to a folder, or out of any with none. */
export async function moveRecords(
	account: Account,
	refs: readonly RecordRef[],
	folderId?: string,
): Promise<void> {
	const body = { folder_id: Number(folderId ?? NO_FOLDER_ID) }

	await editEach(account, refs, (path, priority) =>
		askDiscogs(account, path, { method: 'POST', body, priority }),
	)
}

/** Removes records from the collection. */
export async function removeRecords(account: Account, refs: readonly RecordRef[]): Promise<void> {
	await editEach(account, refs, (path, priority) =>
		askDiscogs(account, path, { method: 'DELETE', priority }),
	)
}

/** Adds a folder with no record. */
export async function createFolder(account: Account, name: string): Promise<VinylFolder> {
	const folder = await askDiscogs(account, collectionPath(account, 'folders'), {
		method: 'POST',
		body: { name },
	})

	const { id, name: stored } = folder as { id: number; name: string }

	return { id: String(id), name: stored }
}

/** Gives a folder a new name. */
export async function renameFolder(account: Account, { id, name }: VinylFolder): Promise<void> {
	await askDiscogs(account, collectionPath(account, `folders/${id}`), {
		method: 'POST',
		body: { name },
	})
}

/** Removes a folder. Discogs refuses that while the folder has a record, so its records must move first. */
export async function removeFolder(account: Account, id: string): Promise<void> {
	await removeOnly(account, collectionPath(account, `folders/${id}`))
}
