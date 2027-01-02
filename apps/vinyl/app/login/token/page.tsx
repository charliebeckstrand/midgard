import type { Metadata } from 'next'
import { TokenSignIn } from '@/components/sign-in'
import { resolveGuestTarget } from '@/server/guest-target'
import type { Query } from '@/utilities/with-query'

export const metadata: Metadata = { title: 'Sign in with a token' }

/** The page reads the session before it renders, so a signed-in user does not see the form before the redirect. */
export const instant = false

/** The sign-in with a personal access token. A signed-in user goes to the page of `?next=`, or to the collection. */
export default async function TokenLogin({ searchParams }: { searchParams: Promise<Query> }) {
	const { next } = await searchParams

	return <TokenSignIn next={await resolveGuestTarget(next)} />
}
