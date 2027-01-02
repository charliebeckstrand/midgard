import { cookies } from 'next/headers'
import { isDevServer } from 'shared/env'
import { seal, unseal } from './seal'

/** A cookie that only the server can read. */
export type SealedCookie<T> = {
	read: () => Promise<T | undefined>
	write: (value: T) => Promise<void>
	clear: () => Promise<void>
}

/**
 * Makes an encrypted cookie that lasts for `span` milliseconds. No script of the
 * page can read it. The browser sends it with a link from another site, such as
 * the way back from Discogs, but not with a write from there.
 */
export function sealedCookie<T>(purpose: string, span: number): SealedCookie<T> {
	// Safari keeps no `Secure` cookie from `http://localhost`, and the prefix needs `Secure`.
	const secure = !isDevServer()

	const name = `${secure ? '__Host-' : ''}vinyl-${purpose}`

	const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' } as const

	return {
		read: async () => {
			const sealed = (await cookies()).get(name)?.value

			return sealed === undefined ? undefined : (unseal(purpose, sealed) as T | undefined)
		},
		write: async (value) => {
			const text = seal(purpose, value, Date.now() + span)

			;(await cookies()).set(name, text, { ...options, maxAge: span / 1000 })
		},
		clear: async () => {
			// A browser takes a change of a `__Host-` cookie only with the same attributes.
			;(await cookies()).set(name, '', { ...options, maxAge: 0 })
		},
	}
}
