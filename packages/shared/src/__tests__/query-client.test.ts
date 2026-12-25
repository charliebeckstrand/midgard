import type { MutationOptions, QueryClient } from '@tanstack/react-query'
import { MutationObserver, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { RequestError } from '../auth/request-error'
import { setSecondStepDialog } from '../auth/second-step-request'
import { createAppQueryClient, latestError } from '../providers/query-client'

// Builds the client of an app, with a spy for the toasts and a spy for the page location.
// The title of a failure toast can change, as it does when the reader picks another locale.
function setup() {
	const toast = vi.fn(() => 'id')

	const assign = vi.fn()

	let title = 'Something went wrong'

	vi.stubGlobal('window', {
		location: { assign, pathname: '/week/3', search: '?predict=1', hash: '' },
	})

	const client = createAppQueryClient({ toast, failureTitle: () => title })

	// Runs one mutation to its end, and keeps its failure off the test.
	const run = (options: MutationOptions<unknown, Error, void>) =>
		new MutationObserver(client, options).mutate().catch(() => undefined)

	const setTitle = (next: string) => {
		title = next
	}

	return { client, toast, assign, run, setTitle }
}

describe('createAppQueryClient', () => {
	it('shows the error of a failed mutation in a toast', async () => {
		const { toast, assign, run } = setup()

		await run({
			mutationFn: () => Promise.reject(new RequestError('The week has kicked off', 409)),
		})

		expect(toast).toHaveBeenCalledWith(
			expect.objectContaining({ severity: 'error', description: 'The week has kicked off' }),
		)

		expect(assign).not.toHaveBeenCalled()
	})

	it('words the title of the toast when the mutation fails, in the newest locale', async () => {
		const { toast, run, setTitle } = setup()

		setTitle('Algo salió mal')

		await run({ mutationFn: () => Promise.reject(new RequestError('Conflict', 409)) })

		expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Algo salió mal' }))
	})

	it('shows a failure that has no status, such as an offline request', async () => {
		const { toast, run } = setup()

		await run({ mutationFn: () => Promise.reject(new TypeError('Failed to fetch')) })

		expect(toast).toHaveBeenCalledWith(
			expect.objectContaining({ severity: 'error', description: 'Failed to fetch' }),
		)
	})

	it('shows no toast for a mutation whose page shows the error in place', async () => {
		const { toast, run } = setup()

		await run({
			mutationFn: () => Promise.reject(new RequestError('Sign in again', 403)),
			meta: { inlineError: true },
		})

		expect(toast).not.toHaveBeenCalled()
	})

	describe('a session that waits for its second step', () => {
		const refusal = () =>
			Promise.reject(new RequestError('Confirm that it is you', 403, 'second_step_required'))

		it('goes to the sign-in page, with no toast', async () => {
			const { toast, assign, run } = setup()

			await run({ mutationFn: refusal })

			expect(assign).toHaveBeenCalledExactlyOnceWith('/login?next=%2Fweek%2F3%3Fpredict%3D1')

			expect(toast).not.toHaveBeenCalled()
		})

		it('stays on a page whose dialog asked for the step', async () => {
			const { toast, assign, run } = setup()

			setSecondStepDialog(async () => false)

			onTestFinished(() => setSecondStepDialog(undefined))

			await run({ mutationFn: refusal })

			expect(assign).not.toHaveBeenCalled()

			expect(toast).toHaveBeenCalledOnce()
		})
	})

	it('says on the sign-in page that too many wrong tries ended the session', async () => {
		const { toast, assign, run } = setup()

		await run({
			mutationFn: () => Promise.reject(new RequestError('Too many tries', 410, 'sign_in_expired')),
		})

		expect(assign).toHaveBeenCalledExactlyOnceWith('/login?expired=true')

		expect(toast).not.toHaveBeenCalled()
	})

	it('sends an ended session to the sign-in page from a mutation, with no toast', async () => {
		const { toast, assign, run } = setup()

		await run({ mutationFn: () => Promise.reject(new RequestError('Not authenticated', 401)) })

		expect(assign).toHaveBeenCalledWith('/login?next=%2Fweek%2F3%3Fpredict%3D1')

		expect(toast).not.toHaveBeenCalled()
	})

	it('sends an ended session to the sign-in page from a mutation that shows its error in place', async () => {
		const { assign, run } = setup()

		await run({
			mutationFn: () => Promise.reject(new RequestError('Not authenticated', 401)),
			meta: { inlineError: true },
		})

		expect(assign).toHaveBeenCalledWith('/login?next=%2Fweek%2F3%3Fpredict%3D1')
	})

	it('sends an ended session to the sign-in page from a query', async () => {
		const { client, toast, assign } = setup()

		await client
			.fetchQuery({
				queryKey: ['x'],
				queryFn: () => Promise.reject(new RequestError('Not authenticated', 401)),
				retry: false,
			})
			.catch(() => undefined)

		expect(assign).toHaveBeenCalledWith('/login?next=%2Fweek%2F3%3Fpredict%3D1')

		expect(toast).not.toHaveBeenCalled()
	})

	it.each([
		['once a read that the gateway refuses', new RequestError('Not authenticated', 401), 1],
		['once a read of data that does not exist', new RequestError('Not found', 404), 1],
		['again a read that reaches a rate limit', new RequestError('Too many requests', 429), 4],
		['again a read that times out', new RequestError('Timeout', 408), 4],
		['again a read that the gateway fails', new RequestError('Unavailable', 503), 4],
		['again a read with no answer', new TypeError('Failed to fetch'), 4],
	])('sends %s', async (_name, error, sends) => {
		const { client } = setup()

		const queryFn = vi.fn(() => Promise.reject(error))

		const observer = new QueryObserver(client, { queryKey: ['x'], queryFn, retryDelay: 0 })

		await new Promise<void>((resolve) => {
			onTestFinished(observer.subscribe(({ isError }) => isError && resolve()))
		})

		expect(queryFn).toHaveBeenCalledTimes(sends)
	})

	// Mounts a reader of a list, whose reads answer in the order of `answers`.
	function read(client: QueryClient) {
		const answers: Array<(list: string[]) => void> = []

		const queryFn = vi.fn(() => new Promise<string[]>((resolve) => answers.push(resolve)))

		const observer = new QueryObserver(client, {
			queryKey: ['list'],
			queryFn,
			initialData: ['a', 'b'],
		})

		onTestFinished(observer.subscribe(() => undefined))

		return { answers, queryFn, data: () => observer.getCurrentResult().data }
	}

	it('reads again after a write during a read, and drops the older answer', async () => {
		const { client } = setup()

		const { answers, queryFn, data } = read(client)

		expect(queryFn).toHaveBeenCalledTimes(1)

		client.setQueryData(['list'], ['b'])

		expect(queryFn).toHaveBeenCalledTimes(2)

		answers[0]?.(['a', 'b'])

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(data()).toEqual(['b'])

		answers[1]?.(['b', 'c'])

		await vi.waitFor(() => expect(data()).toEqual(['b', 'c']))

		expect(queryFn).toHaveBeenCalledTimes(2)
	})

	it('reads again after a write during a prefetch, which has no reader', async () => {
		const { client } = setup()

		const answers: Array<(value: string) => void> = []

		const queryFn = vi.fn(() => new Promise<string>((resolve) => answers.push(resolve)))

		void client.prefetchQuery({ queryKey: ['stats'], queryFn })

		client.setQueryData(['stats'], 'written')

		answers[0]?.('old')

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(client.getQueryData(['stats'])).toBe('written')

		expect(queryFn).toHaveBeenCalledTimes(2)
	})

	it('reads nothing after a write with no read in flight', async () => {
		const { client } = setup()

		const { answers, queryFn, data } = read(client)

		answers[0]?.(['a', 'b', 'c'])

		await vi.waitFor(() => expect(data()).toEqual(['a', 'b', 'c']))

		client.setQueryData(['list'], ['b'])

		expect(data()).toEqual(['b'])

		expect(queryFn).toHaveBeenCalledTimes(1)
	})

	it('leaves a failed query to the page that reads it', async () => {
		const { client, toast, assign } = setup()

		await client
			.fetchQuery({
				queryKey: ['x'],
				queryFn: () => Promise.reject(new RequestError('Unavailable', 503)),
				retry: false,
			})
			.catch(() => undefined)

		expect(assign).not.toHaveBeenCalled()

		expect(toast).not.toHaveBeenCalled()
	})
})

describe('latestError', () => {
	const failed = (message: string, submittedAt: number) => ({
		error: new Error(message),
		submittedAt,
	})

	const idle = { error: null, submittedAt: 0 }

	it('is null when no mutation ran', () => {
		expect(latestError(idle, idle)).toBeNull()
	})

	it('is the error of the mutation that ran last', () => {
		expect(latestError(failed('first', 1), failed('second', 2))?.message).toBe('second')
	})

	it('clears when a later mutation succeeds', () => {
		expect(latestError(failed('old', 1), { error: null, submittedAt: 2 })).toBeNull()
	})

	it('keeps an error that is later than an idle mutation', () => {
		expect(latestError(idle, failed('only', 5))?.message).toBe('only')
	})
})
