'use client'

import { useRouter } from 'next/navigation'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { PasswordInput } from 'ui/password-input'
import { Stack } from 'ui/structure/stack'
import { signInWithToken } from '../../api/session-api'
import { signInAddress } from '../../utilities/return-target'

/** Where a user makes a personal access token. */
const TOKEN_PAGE = 'https://www.discogs.com/settings/developers'

/** Props for {@link TokenSignIn}. */
export type TokenSignInProps = {
	/** The page to open after the sign-in. */
	next: string
}

/** The form for a personal access token. */
export function TokenSignIn({ next }: TokenSignInProps) {
	const { bfcacheId } = useRouter()

	const handleSubmit: FormSubmitHandler<{ token: string }> = async ({ token }) => {
		try {
			await signInWithToken(token.trim())
		} catch (error) {
			return { formError: error instanceof Error ? error.message : String(error) }
		}

		// A full page load, because the router can still hold the redirect of the page to the sign-in.
		window.location.replace(next)

		// The submit does not end, so the form keeps its loading state until the next page replaces this one.
		return new Promise<never>(() => {})
	}

	return (
		// Next hides the page that the user leaves and keeps its state, so the key gives each visit a new form.
		<Form<{ token: string }> key={bfcacheId} defaultValues={{ token: '' }} onSubmit={handleSubmit}>
			<Stack gap="lg">
				<FormError />

				<Field name="token" required>
					<Label>Personal access token</Label>
					{/* The page opens because the user asked for this field. */}
					<PasswordInput autoFocus autoComplete="current-password" />
				</Field>

				<Stack gap="sm">
					<FormSubmit className="w-full">Sign in</FormSubmit>

					<Button variant="plain" className="w-full" href={signInAddress(next)}>
						Back
					</Button>
				</Stack>

				<Button variant="bare" className="self-center" href={TOKEN_PAGE} target="_blank">
					Get a token
				</Button>
			</Stack>
		</Form>
	)
}
