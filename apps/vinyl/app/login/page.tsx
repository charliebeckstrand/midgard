import type { Metadata } from 'next'
import { SignIn } from '@/components/sign-in'
import { resolveGuestTarget } from '@/server/guest-target'
import type { Query } from '@/utilities/with-query'

export const metadata: Metadata = { title: 'Sign in' }

/** The page reads the session before it renders, so a signed-in user does not see the form before the redirect. */
export const instant = false

/** The sign-in. A signed-in user goes to the page of `?next=`, or to the collection. */
export default async function Login({ searchParams }: { searchParams: Promise<Query> }) {
	const { next, error } = await searchParams

	return (
		<SignIn
			next={await resolveGuestTarget(next)}
			error={error === 'expired' || error === 'failed' || error === 'hidden' ? error : undefined}
		/>
	)
}
