// @vitest-environment jsdom
import { sendSignal, startRegistration } from '@simplewebauthn/browser'
import { describe, expect, it, vi } from 'vitest'
import { addPasskey, removePasskey, setEmailCodes } from '../account/account-api'

vi.mock('@simplewebauthn/browser', () => ({
	sendSignal: vi.fn(async () => {}),
	startRegistration: vi.fn(),
}))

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

describe('removePasskey', () => {
	it('tells the browser that the passkey is gone, on the domain that the gateway names', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ rp_id: 'example.com' })),
		)

		await removePasskey('credential-1')

		expect(sendSignal).toHaveBeenCalledExactlyOnceWith({
			signalName: 'unknownCredential',
			rpID: 'example.com',
			credentialID: 'credential-1',
		})
	})

	it('removes the passkey when the browser does not take the signal', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ rp_id: 'example.com' })),
		)

		vi.mocked(sendSignal).mockRejectedValueOnce(new Error('This browser does not support it.'))

		await expect(removePasskey('credential-1')).resolves.toBeUndefined()
	})

	it('keeps the passkey in the browser when the gateway refuses', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Sign in again.' }, { status: 403 })),
		)

		await expect(removePasskey('credential-1')).rejects.toThrow('Sign in again.')

		expect(sendSignal).not.toHaveBeenCalled()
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
