import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { seal, unseal } from '../../server/seal'

beforeEach(() => void vi.stubEnv('VINYL_SESSION_KEY', 'one'))

afterEach(() => {
	vi.useRealTimers()

	vi.unstubAllEnvs()
})

const later = () => Date.now() + 1000

it('gives the value back, and shows none of it', () => {
	const sealed = seal('session', { token: 'secret' }, later())

	expect(unseal('session', sealed)).toEqual({ token: 'secret' })

	expect(Buffer.from(sealed, 'base64url').toString('latin1')).not.toContain('secret')

	expect(seal('session', { token: 'secret' }, later())).not.toBe(sealed)
})

it('gives nothing for a changed text, another cookie, or another key', () => {
	const sealed = seal('session', 'ada', later())

	const bytes = Buffer.from(sealed, 'base64url')

	bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1

	expect(unseal('session', bytes.toString('base64url'))).toBeUndefined()

	expect(unseal('attempt', sealed)).toBeUndefined()

	expect([unseal('session', ''), unseal('session', 'x')]).toEqual([undefined, undefined])

	vi.stubEnv('VINYL_SESSION_KEY', 'two')

	expect(unseal('session', sealed)).toBeUndefined()
})

it('gives nothing after the value expires, also when the browser keeps the cookie', () => {
	vi.useFakeTimers()

	const sealed = seal('session', 'ada', later())

	vi.advanceTimersByTime(1000)

	expect(unseal('session', sealed)).toBeUndefined()
})

it('stops in production without the key', () => {
	const sealed = seal('session', 'ada', later())

	vi.stubEnv('NODE_ENV', 'production')

	vi.stubEnv('VINYL_SESSION_KEY', '')

	expect(() => seal('session', 'ada', later())).toThrow('VINYL_SESSION_KEY is not set')

	expect(() => unseal('session', sealed)).toThrow('VINYL_SESSION_KEY is not set')
})
