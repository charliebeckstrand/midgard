'use client'

import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import { Heading } from 'ui/heading'
import { AuthLayout } from 'ui/layouts'
import { Link } from 'ui/link'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { PasswordInput } from 'ui/password-input'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { signInWithToken } from '../../api/session-api'

/** Where a user makes a personal access token. */
const TOKEN_PAGE = 'https://www.discogs.com/settings/developers'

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

/** The form for a personal access token. */
function TokenForm({ next }: Pick<SignInProps, 'next'>) {
	const handleSubmit: FormSubmitHandler<{ token: string }> = async ({ token }) => {
		try {
			await signInWithToken(token.trim())
		} catch (error) {
			return { formError: error instanceof Error ? error.message : String(error) }
		}

		// A full page load, because the router can still hold the redirect of the page to the sign-in.
		window.location.replace(next)

		return undefined
	}

	return (
		<Form<{ token: string }> defaultValues={{ token: '' }} onSubmit={handleSubmit}>
			<Stack gap="lg">
				<FormError />

				<Field name="token" required>
					<Label>Personal access token</Label>
					{/* The field shows because the user asked for it. */}
					<PasswordInput autoFocus autoComplete="current-password" />
				</Field>

				<FormSubmit className="w-full">Sign in</FormSubmit>

				<Text className="text-center">
					<Link href={TOKEN_PAGE} target="_blank" underline>
						Get a token
					</Link>
				</Text>
			</Stack>
		</Form>
	)
}

/** The sign-in: with the page of Discogs, or with a personal access token. */
export function SignIn({ next, error }: SignInProps) {
	const [withToken, setWithToken] = useState(false)

	return (
		<AuthLayout>
			<Stack gap="xl" className="w-full p-6 sm:max-w-sm">
				<Heading className="text-center">Sign in</Heading>

				{error && (
					<Alert severity="error" variant="soft">
						{ERRORS[error]}
					</Alert>
				)}

				<Button
					variant={withToken ? 'outline' : 'solid'}
					className="w-full"
					// A full page load: the server answers with a redirect to Discogs.
					onClick={() => window.location.assign(`/login/discogs?${new URLSearchParams({ next })}`)}
				>
					Continue with Discogs
				</Button>

				{withToken ? (
					<TokenForm next={next} />
				) : (
					<Button variant="plain" className="w-full" onClick={() => setWithToken(true)}>
						Use a token
					</Button>
				)}
			</Stack>
		</AuthLayout>
	)
}
