import type { RecordChange, RecordRef } from '../types'
import { GRADES } from '../utilities/grades'
import { isId } from '../utilities/is-id'
import { RECORDS_LIMIT } from '../utilities/records-limit'
import type { Account, Credential } from './account'
import { forgetOwnCollection } from './collection'
import { GUEST } from './credentials'
import { DiscogsError, canReadAhead } from './discogs-client'
import { endSession, isRevoked, isUnauthorized, readAccount } from './session'

/** An answer that tells why the app does not do what the browser asks. */
export function refuse(status: number, message: string): Response {
	return Response.json({ message }, { status })
}

/** Sends the browser to `address`. A path stays relative, because the server does not always know its public origin. */
export function redirectTo(address: string): Response {
	return new Response(null, { status: 303, headers: { location: address } })
}

/** Whether a page of the app sends `request`. A page of another site can send one with the cookies of the user. */
export function fromApp(request: Request): boolean {
	return request.headers.get('sec-fetch-site') === 'same-origin'
}

/** The fields of the JSON in the body of `request`. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
	return Object(await request.json().catch(() => undefined))
}

/** A body that does not have the form that its path takes. */
class BodyError extends Error {}

/** A session whose token Discogs takes no more. */
class SessionError extends Error {}

/**
 * The answer with what `read` gives, which can be an answer itself. A read that gives `null` is a `404`. A read
 * that Discogs refuses is a `422`. Each other failure is a `503`, which the
 * browser tries again for a read.
 */
export async function answer(read: () => Promise<unknown>): Promise<Response> {
	try {
		const data = await read()

		if (data instanceof Response) return data

		if (data === undefined) return new Response(null, { status: 204 })

		return data === null ? refuse(404, 'Not found.') : Response.json(data)
	} catch (error) {
		if (error instanceof BodyError) return refuse(400, 'Something is wrong with this request.')

		if (error instanceof SessionError) return signedOut()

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

/** The answer for a user with no session. The browser then goes to the sign-in. */
function signedOut(): Response {
	return refuse(401, 'Sign in again.')
}

/** Runs `read` for `account`, and ends its session when Discogs takes its token no more. */
async function readAs(
	account: Account,
	read: (account: Account) => Promise<unknown>,
): Promise<unknown> {
	try {
		return await read(account)
	} catch (error) {
		if (isUnauthorized(error) && (await isRevoked(account))) {
			await endSession()

			throw new SessionError()
		}

		throw error
	}
}

/**
 * As {@link answer}, for a signed-in user only. The app is thus no open proxy to
 * Discogs. `read` gets the account of the user.
 */
export async function answerOwner(read: (account: Account) => Promise<unknown>): Promise<Response> {
	// The read of the session is not in `answer`, because the build stops there with
	// a rejection that Next must get.
	const account = await readAccount()

	return account ? answer(() => readAs(account, read)) : signedOut()
}

/**
 * As {@link answer}, for anyone. A signed-in reader uses their own requests of
 * the minute, and a guest those that all guests share.
 */
export async function answerAnyone(
	read: (credential: Credential) => Promise<unknown>,
): Promise<Response> {
	const account = await readAccount()

	return answer(() => (account ? readAs(account, read) : read(GUEST)))
}

/**
 * As {@link answerOwner}, for a write. `write` gets the account and the fields of
 * the body. Only a page of the app can send it. The server then drops what it
 * keeps for the owner.
 */
export async function answerWrite(
	request: Request,
	write: (account: Account, body: Record<string, unknown>) => Promise<unknown>,
): Promise<Response> {
	if (!fromApp(request)) return refuse(403, 'Only the app can do this.')

	return answerOwner(async (account) => {
		const body = await readBody(request)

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

/** The personal access token in a field of a body. A header can hold it, so it has no space and no line break. */
export function readToken(value: unknown): string {
	return expect(
		value,
		(token): token is string => typeof token === 'string' && /^[\x21-\x7e]{1,200}$/.test(token),
	)
}
