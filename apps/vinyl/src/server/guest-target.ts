import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { returnTarget } from '../utilities/return-target'
import { readAccount } from './session'

/** Gives a guest the page to open after the sign-in, from `?next=`. Sends a signed-in user to that page. */
export async function resolveGuestTarget(next: unknown): Promise<string> {
	// The session reads the time, which Next takes only after a request came.
	await connection()

	const target = returnTarget(next)

	if (await readAccount()) redirect(target)

	return target
}
