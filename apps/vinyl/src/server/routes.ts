import type { RecordChange, RecordRef } from '../types'
import { GRADES } from '../utilities/grades'
import { isId } from '../utilities/is-id'
import { RECORDS_LIMIT } from '../utilities/records-limit'
import type { Account, Credential } from './account'
import { forgetOwnCollection, readOwner } from './collection'
import { DiscogsError, canReadAhead } from './discogs-client'
import { readServerAccount } from './discogs-collection'

function refuse(status: number, message: string): Response {
	return Response.json({ message }, { status })
}

/** A body that does not have the form that its path takes. */
class BodyError extends Error {}

/**
 * The answer with what `read` gives. A read that gives `null` is a `404`. A read
 * that Discogs refuses is a `422`. Each other failure is a `503`, which the
 * browser tries again for a read.
 */
export async function answer(read: () => Promise<unknown>): Promise<Response> {
	try {
		const data = await read()

		if (data === undefined) return new Response(null, { status: 204 })

		return data === null ? refuse(404, 'Not found.') : Response.json(data)
	} catch (error) {
		if (error instanceof BodyError) return refuse(400, 'Something is wrong with this request.')

		console.error(error)

		const refused = error instanceof DiscogsError && [400, 404, 409, 422].includes(error.status)

		return refused ? refuse(422, 'Discogs refused this.') : refuse(503, 'Discogs is busy.')
	}
}

/**
 * Whether `request` reads ahead of the reader (`?ahead`) while Discogs has no room
 * for that. The answer is then `undefined`, and the browser can ask again later. A
 * read ahead thus never waits for a turn, so a reader who opens the record never
 * waits for it.
 */
export function mustWait(request: Request, credential: Credential): boolean {
	return new URL(request.url).searchParams.has('ahead') && !canReadAhead(credential)
}

/**
 * As {@link answer}, for the owner of the collection only. `read` gets the account. The app is thus no
 * open proxy to the account of the token.
 */
export async function answerOwner(read: (account: Account) => Promise<unknown>): Promise<Response> {
	// The read of the session is not in `answer`, because the build stops there with
	// a rejection that Next must get.
	if ((await readOwner()) === undefined) return refuse(403, 'Only the owner can do this.')

	return answer(async () => read(await readServerAccount()))
}

/**
 * As {@link answerOwner}, for a write. `write` gets the account and the fields of the body. A
 * page of another site can send a request with the cookies of the owner, so the
 * browser must tell that the page of the app sends it. The server then drops
 * what it keeps for the owner.
 */
export async function answerWrite(
	request: Request,
	write: (account: Account, body: Record<string, unknown>) => Promise<unknown>,
): Promise<Response> {
	if (request.headers.get('sec-fetch-site') !== 'same-origin') {
		return refuse(403, 'Only the app can do this.')
	}

	return answerOwner(async (account) => {
		const body = Object(await request.json().catch(() => undefined))

		try {
			return await write(account, body)
		} finally {
			// A write that fails can have changed some of its records.
			forgetOwnCollection(account)
		}
	})
}

/** `value` when `check` takes it. Else the answer is a `400`. */
function expect<T>(value: unknown, check: (value: unknown) => value is T): T {
	if (!check(value)) throw new BodyError()

	return value
}

/** The id in a field of a body. */
export function readId(value: unknown): string {
	return expect(value, isId)
}

/** The id of a folder in a field of a body, or `undefined` for none. */
export function readFolderId(value: unknown): string | undefined {
	return value === undefined || value === null ? undefined : readId(value)
}

/** The name in a field of a body. */
export function readFolderName(value: unknown): string {
	return expect(value, (name): name is string => typeof name === 'string' && name.trim() !== '')
}

/** One record of a body. */
export function readRef(value: unknown): RecordRef {
	const { id, releaseId, folderId } = Object(value) as Record<string, unknown>

	return { id: readId(id), releaseId: readId(releaseId), folderId: readFolderId(folderId) }
}

/** The records of a body, {@link RECORDS_LIMIT} at most. */
export function readRefs(value: unknown): RecordRef[] {
	const isShort = (list: unknown): list is unknown[] =>
		Array.isArray(list) && list.length <= RECORDS_LIMIT

	return expect(value, isShort).map(readRef)
}

const isStars = (value: unknown): value is number | undefined =>
	value === undefined || (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 5)

const isGrade = (value: unknown): value is keyof typeof GRADES | undefined =>
	value === undefined || (typeof value === 'string' && Object.hasOwn(GRADES, value))

const isNote = (value: unknown): value is string | undefined =>
	value === undefined || typeof value === 'string'

/** The change of a record in a body. */
export function readChange(value: unknown): RecordChange {
	const { rating, mediaCondition, sleeveCondition, notes } = Object(value) as Record<
		string,
		unknown
	>

	return {
		rating: expect(rating, isStars),
		mediaCondition: expect(mediaCondition, isGrade),
		sleeveCondition: expect(sleeveCondition, isGrade),
		notes: expect(notes, isNote),
	}
}
