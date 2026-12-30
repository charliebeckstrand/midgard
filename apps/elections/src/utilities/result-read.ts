import type { Seed } from 'shared/queries'

const READ_AT = 'X-Elections-Read-At'

/** Marks the start of a result read, not the time at which its answer arrives. */
export async function readResult<Data>(read: () => Promise<Data>): Promise<Seed<Data>> {
	const readAt = Date.now()

	return { data: await read(), readAt }
}

/** Keeps the body of the result API unchanged for browsers already open. */
export function resultHeaders(read: Seed<unknown>): HeadersInit {
	return { [READ_AT]: String(read.readAt) }
}

/** Reads the server's time from the response, never from the browser's clock. */
export function resultSeed<Data>(response: Response, data: Data): Seed<Data> {
	const readAt = Number(response.headers.get(READ_AT))

	if (!Number.isSafeInteger(readAt) || readAt <= 0) {
		throw new Error('The results did not load. Try again.')
	}

	return { data, readAt }
}
