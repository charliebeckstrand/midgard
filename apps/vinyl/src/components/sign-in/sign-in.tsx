'use client'

import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Stack } from 'ui/structure/stack'
import type { SignInError } from '../../utilities/return-target'

const ERRORS: Readonly<Record<SignInError, string>> = {
	failed: "Couldn't sign in with Discogs. Try again.",
	expired: 'Discogs ended your access. Sign in again.',
	hidden: 'This collection is private or does not exist.',
}

/** Props for {@link SignIn}. */
export type SignInProps = {
	/** The page to open after the sign-in. */
	next: string
	/** Why the sign-in opens, when the user did not ask for it. */
	error?: SignInError
}

/** The ways to sign in: with the page of Discogs, or with a personal access token. */
export function SignIn({ next, error }: SignInProps) {
	const query = new URLSearchParams({ next })

	return (
		<>
			{error && (
				<Alert severity={error === 'hidden' ? 'info' : 'error'} variant="soft">
					{ERRORS[error]}
				</Alert>
			)}

			<Stack gap="sm">
				<Button
					className="w-full"
					// A full page load: the server answers with a redirect to Discogs.
					onClick={() => window.location.assign(`/login/discogs?${query}`)}
				>
					Continue with Discogs
				</Button>

				<Button variant="plain" className="w-full" href={`/login/token?${query}`}>
					Use a token
				</Button>
			</Stack>
		</>
	)
}
