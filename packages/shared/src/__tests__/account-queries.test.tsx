// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { Factors, Identity, Passkey } from '../account/account-api'
import { addPasskey, fetchFactors } from '../account/account-api'
import {
	accountKeys,
	useAddPasskey,
	useConfirmTotp,
	useFactors,
	useGenerateRecoveryCodes,
	useRemovePasskey,
	useRemovePassword,
	useRemoveTotp,
	useSetEmailCodes,
	useSetPassword,
	useSignOutElsewhere,
	useStartEmailChange,
	useUnlinkIdentity,
} from '../account/account-queries'

const refresh = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

vi.mock('../account/account-api', () => ({
	confirmTotp: vi.fn(async () => undefined),
	fetchFactors: vi.fn(),
	removePassword: vi.fn(async () => undefined),
	setPassword: vi.fn(async () => undefined),
	startEmailChange: vi.fn(async () => undefined),
	generateRecoveryCodes: vi.fn(async () => []),
	removeTotp: vi.fn(async () => undefined),
	signOutElsewhere: vi.fn(async () => undefined),
	addPasskey: vi.fn(),
	removePasskey: vi.fn(async () => undefined),
	setEmailCodes: vi.fn(async () => undefined),
	unlinkIdentity: vi.fn(async () => undefined),
}))

const factors: Factors = {
	enabled: true,
	email: false,
	passkeys: 2,
	totp: false,
	recovery_codes: 0,
}

function passkey(id: string): Passkey {
	return { id, name: null, created_at: '2026-11-01T00:00:00.000Z', last_used_at: null }
}

function identity(provider: Identity['provider']): Identity {
	return { provider, email: `me@${provider}.test`, created_at: '2026-11-01T00:00:00.000Z' }
}

/** A client with the factors in the cache, and the hook rendered on it. */
function setup<T>(hook: () => T) {
	// The server seeded the data. A refetch starts on invalidation, not on mount.
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Infinity, retry: false } },
	})

	onTestFinished(() => client.clear())

	client.setQueryData(accountKeys.factors, factors)

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	)

	const { result } = renderHook(hook, { wrapper })

	return { client, result }
}

describe('useAddPasskey', () => {
	it('adds the new passkey to the end of the cached list, and marks the factors stale', async () => {
		vi.mocked(addPasskey).mockResolvedValue(passkey('p2'))

		const { client, result } = setup(() => useAddPasskey())

		client.setQueryData(accountKeys.passkeys, [passkey('p1')])

		await act(() => result.current.mutateAsync())

		expect(client.getQueryData(accountKeys.passkeys)).toEqual([passkey('p1'), passkey('p2')])

		expect(client.getQueryState(accountKeys.factors)?.isInvalidated).toBe(true)
	})

	it('starts the list when the cache holds no passkeys', async () => {
		vi.mocked(addPasskey).mockResolvedValue(passkey('p1'))

		const { client, result } = setup(() => useAddPasskey())

		await act(() => result.current.mutateAsync())

		expect(client.getQueryData(accountKeys.passkeys)).toEqual([passkey('p1')])
	})
})

describe('useRemovePasskey', () => {
	it('removes only that passkey from the cached list, and marks the factors stale', async () => {
		const { client, result } = setup(() => useRemovePasskey())

		client.setQueryData(accountKeys.passkeys, [passkey('p1'), passkey('p2'), passkey('p3')])

		await act(() => result.current.mutateAsync('p2'))

		expect(client.getQueryData(accountKeys.passkeys)).toEqual([passkey('p1'), passkey('p3')])

		expect(client.getQueryState(accountKeys.factors)?.isInvalidated).toBe(true)
	})
})

describe('useUnlinkIdentity', () => {
	it('removes only that provider from the cached list', async () => {
		const { client, result } = setup(() => useUnlinkIdentity())

		client.setQueryData(accountKeys.identities, [identity('github'), identity('google')])

		await act(() => result.current.mutateAsync('github'))

		expect(client.getQueryData(accountKeys.identities)).toEqual([identity('google')])
	})
})

describe('a change of the sign-in', () => {
	/** Renders `hook`, and gives a function that runs its mutation with `value`. */
	function change<Value>(
		hook: () => { mutateAsync: (value: Value) => Promise<unknown> },
		value: Value,
	) {
		const { client, result } = setup(hook)

		return { client, run: () => result.current.mutateAsync(value) }
	}

	// The recent activity comes from the server page. The proof of a change can use
	// a recovery code, so each change also reads the factors again.
	it.each([
		['adds a passkey', () => change(useAddPasskey, undefined)],
		['removes a passkey', () => change(useRemovePasskey, 'p1')],
		['turns on the authenticator app', () => change(useConfirmTotp, '123456')],
		['removes the authenticator app', () => change(useRemoveTotp, undefined)],
		['turns on the emailed codes', () => change(useSetEmailCodes, true)],
		['makes recovery codes', () => change(useGenerateRecoveryCodes, undefined)],
		['disconnects an account', () => change(useUnlinkIdentity, 'github' as const)],
		['ends the other sessions', () => change(useSignOutElsewhere, undefined)],
		['removes the password', () => change(useRemovePassword, undefined)],
	])('reads the page and the factors again when it %s', async (_, render) => {
		vi.mocked(addPasskey).mockResolvedValue(passkey('p1'))

		const { client, run } = render()

		await act(run)

		expect(client.getQueryState(accountKeys.factors)?.isInvalidated).toBe(true)

		expect(refresh).toHaveBeenCalledOnce()
	})

	// The dialog of each of these changes refreshes the page itself.
	it.each([
		['sets a password', () => change(useSetPassword, { password: 'a-new-password' })],
		['starts an email change', () => change(useStartEmailChange, 'new@example.com')],
	])('reads the factors again when it %s', async (_, render) => {
		const { client, run } = render()

		await act(run)

		expect(client.getQueryState(accountKeys.factors)?.isInvalidated).toBe(true)

		expect(refresh).not.toHaveBeenCalled()
	})

	it('stays pending until the page has the new factors', async () => {
		let read = (_: Factors) => {}

		vi.mocked(fetchFactors)
			.mockReset()
			.mockReturnValue(
				new Promise((resolve) => {
					read = resolve
				}),
			)

		const { result } = setup(() => ({
			factors: useFactors({ data: factors, readAt: Date.now() }),
			confirm: useConfirmTotp(),
		}))

		expect(fetchFactors).not.toHaveBeenCalled()

		await act(async () => result.current.confirm.mutate('123456'))

		// Wait for the refetch to start before giving it its answer.
		await waitFor(() => expect(fetchFactors).toHaveBeenCalledOnce())

		await waitFor(() => expect(result.current.confirm.isPending).toBe(true))

		await act(async () => read({ ...factors, totp: true }))

		await waitFor(() => expect(result.current.confirm.isSuccess).toBe(true))

		expect(result.current.factors.data?.totp).toBe(true)
	})
})
