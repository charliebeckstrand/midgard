import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { vinylSessionKey } from 'shared/env'
import { inProcess } from './in-process'

const CIPHER = 'aes-256-gcm'

/** The bytes of the nonce and of the tag, as the cipher wants them. */
const NONCE_BYTES = 12

const TAG_BYTES = 16

/** The key of the cipher. Without `VINYL_SESSION_KEY`, which only production needs, each process has its own. */
function cipherKey(): Buffer {
	const key = vinylSessionKey()

	if (key === undefined) return inProcess('session-key', () => randomBytes(32))

	return createHash('sha256').update(key).digest()
}

/**
 * Encrypts `value` for a cookie, until `expires`, in milliseconds. `purpose`
 * names the cookie, so that the value of one cookie does not open as another one.
 */
export function seal(purpose: string, value: unknown, expires: number): string {
	const nonce = randomBytes(NONCE_BYTES)

	const cipher = createCipheriv(CIPHER, cipherKey(), nonce).setAAD(Buffer.from(purpose))

	const text = Buffer.concat([cipher.update(JSON.stringify({ value, expires })), cipher.final()])

	return Buffer.concat([nonce, cipher.getAuthTag(), text]).toString('base64url')
}

/** The value that {@link seal} encrypted, or `undefined` for a text that it did not write, and after the value expires. */
export function unseal(purpose: string, sealed: string): unknown {
	const bytes = Buffer.from(sealed, 'base64url')

	const start = NONCE_BYTES + TAG_BYTES

	// A key that is not set is an error of the deployment, so it is not in the `try`.
	const key = cipherKey()

	try {
		const decipher = createDecipheriv(CIPHER, key, bytes.subarray(0, NONCE_BYTES), {
			authTagLength: TAG_BYTES,
		})
			.setAAD(Buffer.from(purpose))
			.setAuthTag(bytes.subarray(NONCE_BYTES, start))

		const text = Buffer.concat([decipher.update(bytes.subarray(start)), decipher.final()])

		const { value, expires } = JSON.parse(text.toString())

		return Date.now() < expires ? value : undefined
	} catch {
		return undefined
	}
}
