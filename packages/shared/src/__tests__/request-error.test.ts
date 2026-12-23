import { describe, expect, it } from 'vitest'
import { RequestError, unwrap } from '../auth/request-error'

const answer = (status: number, error?: { message?: string; code?: string } | string) =>
	unwrap(Promise.resolve({ error, response: new Response(null, { status }) }))

describe('unwrap', () => {
	it('keeps the message and the status of the gateway', async () => {
		await expect(answer(409, { message: 'The week has kicked off' })).rejects.toEqual(
			new RequestError('The week has kicked off', 409),
		)
	})

	it('keeps the code of the gateway', async () => {
		await expect(
			answer(403, { message: 'Confirm that it is you', code: 'second_step_required' }),
		).rejects.toMatchObject({ status: 403, code: 'second_step_required' })
	})

	it.each([
		['a page of a proxy', '<html>502 Bad Gateway</html>'],
		['no body', undefined],
		['a body with no message', {}],
		// The client gives the JSON of the body as it is.
		['a null body', null as never],
		['an empty message', { message: '' }],
	])('gives plain words for %s', async (_name, error) => {
		await expect(answer(502, error)).rejects.toEqual(
			new RequestError('The server had a problem. Try again soon.', 502),
		)
	})

	it('gives plain words when no answer comes, and keeps the type and the cause', async () => {
		const cause = new TypeError('Failed to fetch')

		const error = await unwrap(Promise.reject(cause)).catch((thrown: unknown) => thrown)

		expect(error).toBeInstanceOf(TypeError)

		expect(error).toMatchObject({
			message: 'The server did not answer. Check your connection and try again.',
			cause,
		})
	})

	it('passes an abort', async () => {
		const abort = new DOMException('Aborted', 'AbortError')

		await expect(unwrap(Promise.reject(abort))).rejects.toBe(abort)
	})
})
