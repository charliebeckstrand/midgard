import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { SignIn } from '@/components/sign-in'
import { readAccount } from '@/server/session'
import { returnTarget } from '@/utilities/return-target'
import type { Query } from '@/utilities/with-query'

export const metadata: Metadata = { title: 'Sign in' }

/** The page reads the session before it renders, so a signed-in user does not see the form before the redirect. */
export const instant = false

/** The sign-in. A signed-in user goes to the page of `?next=`, or to the collection. */
export default async function Login({ searchParams }: { searchParams: Promise<Query> }) {
	// The session reads the time, which Next takes only after a request came.
	await connection()

	const { next, error } = await searchParams

	const target = returnTarget(next)

	if (await readAccount()) redirect(target)

	return (
		<SignIn next={target} error={error === 'expired' || error === 'failed' ? error : undefined} />
	)
}
