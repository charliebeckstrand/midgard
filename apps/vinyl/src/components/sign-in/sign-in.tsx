'use client'

import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Stack } from 'ui/structure/stack'

const ERRORS = {
	failed: "Couldn't sign in with Discogs. Try again.",
	expired: 'Discogs ended your access. Sign in again.',
}

/** Props for {@link SignIn}. */
export type SignInProps = {
	/** The page to open after the sign-in. */
	next: string
	/** Why the last sign-in failed or ended. */
	error?: keyof typeof ERRORS
}

/** The ways to sign in: with the page of Discogs, or with a personal access token. */
export function SignIn({ next, error }: SignInProps) {
	const query = new URLSearchParams({ next })

	return (
		<>
			{error && (
				<Alert severity="error" variant="soft">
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
