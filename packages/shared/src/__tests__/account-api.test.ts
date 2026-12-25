// @vitest-environment jsdom
import { startRegistration } from '@simplewebauthn/browser'
import { describe, expect, it, vi } from 'vitest'
import { addPasskey, setEmailCodes } from '../account/account-api'

vi.mock('@simplewebauthn/browser', () => ({ startRegistration: vi.fn() }))

describe('addPasskey', () => {
	it('gives a message for the reader when the browser does not make the passkey', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({})),
		)

		vi.mocked(startRegistration).mockRejectedValue(
			new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError'),
		)

		await expect(addPasskey()).rejects.toThrow('Adding the passkey did not complete. Try again.')
	})

	it('keeps the message of the gateway when the gateway refuses', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Sign in again.' }, { status: 403 })),
		)

		await expect(addPasskey()).rejects.toThrow('Sign in again.')

		expect(startRegistration).not.toHaveBeenCalled()
	})
})

describe('setEmailCodes', () => {
	it.each([
		[true, 'PUT'],
		[false, 'DELETE'],
	])('sends %s as %s', async (on, method) => {
		const fetch = vi.fn(async (_request: Request) => new Response(null, { status: 204 }))

		vi.stubGlobal('fetch', fetch)

		await setEmailCodes(on)

		const request = fetch.mock.calls[0]?.[0]

		expect(request?.method).toBe(method)

		expect(new URL(request?.url ?? '').pathname).toBe('/auth/mfa/email')
	})
})
