'use client'

import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { startAuthentication } from '@simplewebauthn/browser'
import type { Schema } from 'auth'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { announce } from 'ui/core'
import { Field, Fieldset, Label } from 'ui/fieldset'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormSubmit } from 'ui/modules/form'
import { PasswordInput } from 'ui/password-input'
import { useIntl } from 'ui/primitives/intl'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { authMessages } from './auth-messages'
import { bifrost } from './bifrost'
import { expireSession } from './return-path'
import type { SecondStepRequest } from './second-step-request'
import { useLeaving } from './use-leaving'
import { useServerError } from './use-server-error'

type ConfirmSignInProps = Omit<Extract<SecondStepRequest, { kind: 'sign-in' }>, 'kind'> & {
	/** Runs after the gateway accepts the proof. */
	onVerified: () => void
	/** Runs when the user gives no proof. */
	onCancel: () => void
	/** Renders the form under its title. */
	render: (title: string, form: ReactNode) => ReactNode
}

type PasswordValues = { password: string }

/**
 * Form that confirms that it is still the signed-in user, with the password or
 * a passkey. It sends the proof to `/auth/session/confirm`, which lets the
 * current session change how the user signs in for the next ten minutes.
 *
 * @internal
 * @remarks
 * A user with neither, whose account comes from GitHub or Google, gets the link
 * that sets a password. The fifth wrong try ends the session, and the page goes
 * to `/login?expired=true`.
 */
export function ConfirmSignIn({
	email,
	password,
	passkey,
	onVerified,
	onCancel,
	render,
}: ConfirmSignInProps) {
	const intl = useIntl()

	const [errorAlert, setServerError] = useServerError()

	const [linkSent, setLinkSent] = useState(false)

	const [leaving, leave] = useLeaving()

	async function submit(proof: Schema<'ConfirmRequest'>) {
		try {
			const { response, error } = await bifrost.POST('/auth/session/confirm', { body: proof })

			// The form stays disabled until the closed dialog or the next page replaces it.
			if (response.ok) return leave(onVerified)

			if (response.status === 410) return leave(expireSession)

			setServerError(error?.message || intl.formatMessage(authMessages.passwordRejected))
		} catch {
			setServerError(intl.formatMessage(authMessages.unexpected))
		}

		// The alert shows the error, so the form holds no issue.
		return { saved: false } as const
	}

	const handleSubmit: FormSubmitHandler<PasswordValues> = (values) => submit(values)

	// The gateway names only the passkeys of this user. A cancel in the browser throws.
	async function checkPasskey() {
		try {
			const { data: options, error } = await bifrost.POST('/auth/session/verify/options')

			if (!options) {
				setServerError(error?.message || intl.formatMessage(authMessages.passkeyCheckFailed))

				return
			}

			// The gateway passes the options of the browser API through, so its spec names no fields.
			const optionsJSON = options as PublicKeyCredentialRequestOptionsJSON

			await submit({ passkey: await startAuthentication({ optionsJSON }) })
		} catch {
			setServerError(intl.formatMessage(authMessages.passkeyCheckFailed))
		}
	}

	async function sendLink() {
		try {
			const { response, error } = await bifrost.POST('/auth/reset-password', { body: { email } })

			if (!response.ok) {
				setServerError(error?.message || intl.formatMessage(authMessages.requestFailed))

				return
			}

			setServerError('')

			setLinkSent(true)

			announce(intl.formatMessage(authMessages.forgotSent))
		} catch {
			setServerError(intl.formatMessage(authMessages.unexpected))
		}
	}

	return render(
		intl.formatMessage(authMessages.confirmIdentity),
		<Fieldset disabled={leaving}>
			<Stack gap="xl">
				{errorAlert}

				{password && (
					<Form<PasswordValues> defaultValues={{ password: '' }} onSubmit={handleSubmit}>
						<Stack gap="xl">
							<Field name="password" required>
								<Label>{intl.formatMessage(authMessages.password)}</Label>
								<PasswordInput autoComplete="current-password" />
							</Field>

							<FormSubmit className="w-full">
								{intl.formatMessage(authMessages.continue)}
							</FormSubmit>
						</Stack>
					</Form>
				)}

				{passkey && (
					<Button
						type="button"
						variant={password ? 'outline' : undefined}
						className="w-full"
						onClick={checkPasskey}
					>
						{intl.formatMessage(authMessages.usePasskey)}
					</Button>
				)}

				{!password && !passkey && (
					<>
						<Text tone={linkSent ? 'success' : undefined}>
							{intl.formatMessage(linkSent ? authMessages.forgotSent : authMessages.noProof)}
						</Text>

						<Button type="button" className="w-full" onClick={sendLink}>
							{intl.formatMessage(linkSent ? authMessages.sendAnotherLink : authMessages.sendLink)}
						</Button>
					</>
				)}

				<Button type="button" variant="plain" className="self-center" onClick={onCancel}>
					{intl.formatMessage(authMessages.cancel)}
				</Button>
			</Stack>
		</Fieldset>,
	)
}
