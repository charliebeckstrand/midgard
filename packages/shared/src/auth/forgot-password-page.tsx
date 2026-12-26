'use client'

import { useState } from 'react'
import { announce } from 'ui/core'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { AuthLayout } from 'ui/layouts'
import { Link } from 'ui/link'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { useIntl } from 'ui/primitives/intl'
import { Text } from 'ui/text'
import { AuthCard } from './auth-card'
import { authMessages } from './auth-messages'
import { bifrost } from './bifrost'
import { email } from './form-validators'

type ForgotPasswordValues = { email: string }

/**
 * Page that asks for a password reset link: posts the email to
 * `/auth/reset-password`.
 *
 * @remarks
 * The gateway gives the same answer when no account has the email, so the page
 * shows the same notice in both cases. The link in the email opens
 * `/reset-password` on this app.
 */
export function ForgotPasswordPage() {
	const intl = useIntl()

	// Whether a link went out on any try, and whether the last try sent one.
	const [sent, setSent] = useState(false)

	const [notice, setNotice] = useState(false)

	const handleSubmit: FormSubmitHandler<ForgotPasswordValues> = async (values) => {
		try {
			const { response, error } = await bifrost.POST('/auth/reset-password', { body: values })

			if (response.ok) {
				setSent(true)

				setNotice(true)

				// Each send is announced, also a second send with the same notice,
				// whose text does not change (WCAG 4.1.3).
				announce(intl.formatMessage(authMessages.forgotSent))

				return
			}

			setNotice(false)

			const message = error?.message || intl.formatMessage(authMessages.requestFailed)

			// A `400` with no code refuses a format, and the form sends only the email.
			return response.status === 400 && !error?.code
				? { fieldErrors: { email: message } }
				: { formError: message }
		} catch {
			setNotice(false)

			return { formError: intl.formatMessage(authMessages.unexpected) }
		}
	}

	return (
		<AuthLayout>
			<Form<ForgotPasswordValues>
				defaultValues={{ email: '' }}
				validate={{ email: email(intl) }}
				onSubmit={handleSubmit}
			>
				<AuthCard title={intl.formatMessage(authMessages.forgotTitle)}>
					{notice ? (
						<Text tone="success">{intl.formatMessage(authMessages.forgotSent)}</Text>
					) : (
						<Text>{intl.formatMessage(authMessages.forgotIntro)}</Text>
					)}

					<FormError className="w-full" />

					<Field name="email" required>
						<Label>{intl.formatMessage(authMessages.email)}</Label>
						<Input type="email" autoComplete="email" />
					</Field>

					<FormSubmit className="w-full">
						{intl.formatMessage(sent ? authMessages.sendAnotherLink : authMessages.sendLink)}
					</FormSubmit>

					<div className="text-center">
						<Text>
							<Link href="/login" underline>
								{intl.formatMessage(authMessages.backToSignIn)}
							</Link>
						</Text>
					</div>
				</AuthCard>
			</Form>
		</AuthLayout>
	)
}
