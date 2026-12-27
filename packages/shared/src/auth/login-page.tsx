'use client'

import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { startAuthentication } from '@simplewebauthn/browser'
import type { Factors, SignInProvider } from 'auth'
import dynamic from 'next/dynamic'
import { useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode, RefObject } from 'react'
import { Suspense, useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { AuthLayout } from 'ui/layouts'
import { Link } from 'ui/link'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormError, FormSubmit, useFormActions } from 'ui/modules/form'
import { PasswordInput } from 'ui/password-input'
import type { MessageDescriptor } from 'ui/primitives/intl'
import { useIntl } from 'ui/primitives/intl'
import { Text } from 'ui/text'
import { oauthStartPath, signInProviderNames, signOut } from './account'
import { AuthCard } from './auth-card'
import { authMessages, continueWithMessage } from './auth-messages'
import { bifrost } from './bifrost'
import { ErrorAlert } from './error-alert'
import { email } from './form-validators'
import { menuMessages } from './menu-messages'
import { returnPath } from './return-path'
import { secondFactorMethods } from './second-step-request'
import { useLeaving } from './use-leaving'

type LoginValues = { email: string; password: string }

/**
 * The module of the second step. It carries the ui Dialog and the WebAuthn
 * code, and only a session that needs the second step uses it, so the sign-in
 * form does not wait for it.
 */
const loadSecondStep = () => import('./second-step')

/**
 * The form of the second step. The server renders it into the HTML of the
 * page, so the first paint has the form.
 */
const SecondStep = dynamic(() => loadSecondStep().then((module) => module.SecondStep))

/** The messages of the `?error=` codes that a GitHub or Google sign-in comes back with. */
const signInErrors: Record<string, MessageDescriptor> = {
	oauth_failed: authMessages.oauthFailed,
	oauth_unavailable: authMessages.oauthUnavailable,
	email_unverified: authMessages.emailUnverified,
	account_exists: authMessages.accountExists,
	account_inactive: authMessages.accountInactive,
}

/**
 * The message of a `?error=` code. An unknown code reads as a sign-in that did
 * not complete. The lookup reads only own keys, so a code such as `constructor`
 * does not give a key of `Object.prototype`.
 */
function signInError(code: string): MessageDescriptor {
	return (
		(Object.hasOwn(signInErrors, code) ? signInErrors[code] : undefined) ?? authMessages.oauthFailed
	)
}

/**
 * Notice from the query: after registration (`?registered=true`), after a
 * password reset (`?reset=true`), after too many wrong tries of the second
 * step (`?expired=true`), or after a GitHub or Google sign-in that failed
 * (`?error=<code>`).
 *
 * @internal
 * @remarks
 * The only reader of `useSearchParams` on the page. A prerender cannot read the
 * query, so it skips the nearest `Suspense` boundary and leaves that part to the
 * client. Keep this component in its own boundary, so that the rest of the form
 * stays in the prerendered HTML.
 *
 * The notice shows when the page loads, so no control started it. When the
 * user dismisses an error, the focus moves to `returnFocusTo`, the first field
 * of the form under the notice.
 */
function QueryNotice({ returnFocusTo }: { returnFocusTo: RefObject<HTMLElement | null> }) {
	const intl = useIntl()

	const params = useSearchParams()

	const error = params.get('error')

	if (error) {
		return (
			<ErrorAlert key={error} returnFocusTo={returnFocusTo}>
				{intl.formatMessage(signInError(error))}
			</ErrorAlert>
		)
	}

	if (params.get('expired') === 'true') {
		return (
			<ErrorAlert returnFocusTo={returnFocusTo}>
				{intl.formatMessage(authMessages.expired)}
			</ErrorAlert>
		)
	}

	if (params.get('reset') === 'true') {
		return <Text tone="success">{intl.formatMessage(authMessages.passwordSet)}</Text>
	}

	return params.get('registered') === 'true' ? (
		<Text tone="success">{intl.formatMessage(authMessages.registered)}</Text>
	) : null
}

type LoginPageProps = {
	/**
	 * The providers that the gateway has set up, from `getSignInProviders` of
	 * `auth`. Each gets a button. @defaultValue `[]`
	 */
	providers?: SignInProvider[]
	/**
	 * Show the link to `/register` below the form. Set `false` in an app that has
	 * no register page. @defaultValue `true`
	 */
	registration?: boolean
	/**
	 * Show the link to `/forgot-password` below the password. Set `false` in an
	 * app that has no forgot-password page. @defaultValue `true`
	 */
	passwordReset?: boolean
	/**
	 * Refresh the page after each password sign-in, so that the server page
	 * decides if the session needs the second step. Set it in an app that needs
	 * the second step of a session that does not wait for it, such as the admin app.
	 * @defaultValue `false`
	 */
	secondStep?: boolean
	/**
	 * The second factors of a signed-in user that did not give the second step,
	 * from `getFactors` of `auth`. The page shows the form of the second step in
	 * place of the sign-in.
	 */
	factors?: Factors
}

/**
 * The passkey button of the login form. The sign-in runs outside a submit, so
 * the button shows its failure as the issue of the whole form through the
 * actions of the form, as a submit shows its own.
 *
 * @internal
 */
function PasskeyButton({
	signIn,
	children,
}: {
	signIn: () => Promise<string | undefined>
	children: ReactNode
}) {
	const actions = useFormActions()

	const [checking, setChecking] = useState(false)

	return (
		<Button
			type="button"
			variant="outline"
			className="w-full"
			// A second check aborts the first one. A loading button stays enabled, so it keeps the focus.
			loading={checking}
			onClick={async () => {
				actions?.setFormError(null)

				setChecking(true)

				const formError = await signIn()

				setChecking(false)

				if (formError !== undefined) actions?.setFormError(formError)
			}}
		>
			{children}
		</Button>
	)
}

/**
 * Sign-in page: signs in with a password, a passkey, GitHub, or Google, and
 * goes to the page of `?next=` on success, or to `/`.
 *
 * @remarks
 * The `proxy` of `auth` and the query client write `?next=`: the page that
 * needed the sign-in. A GitHub or Google sign-in does not keep it.
 *
 * A GitHub or Google button leaves the app for the provider. The gateway sends
 * the browser back to `/login`, where the server page of the app sends a
 * signed-in user into the app, or to `/login?error=<code>` when the sign-in
 * fails.
 *
 * A sign-in with a password, GitHub, or Google has one step. A passkey sign-in
 * gives the second step at once.
 *
 * A user can turn on emailed codes. A one-step sign-in of that user starts a
 * session that waits for its second step (`getPendingSession` of `auth`). The
 * page then refreshes, and the server page passes `factors`. The form of the
 * second step emails the code at once, and the page goes to `?next=` or `/`
 * when the gateway accepts the proof. After the fifth wrong try, the gateway
 * ends the session, and the page loads `/login?expired=true`. "Sign out" ends
 * the session.
 *
 * For a session that does not wait, a page that needs the second step asks for
 * it later, in the `SecondStepDialog`.
 *
 * Next prerenders all of the page except the notices from the query, which
 * render only on the client.
 */
export function LoginPage({
	providers = [],
	registration = true,
	passwordReset = true,
	secondStep = false,
	factors,
}: LoginPageProps) {
	const intl = useIntl()

	const router = useRouter()

	const [leaving, leave] = useLeaving()

	// Whether the page opened with the second step, and not after a sign-in on it.
	const [opened] = useState(factors !== undefined)

	const emailField = useRef<HTMLInputElement>(null)

	// A full page load, because the router can still hold the redirect of the page to
	// the sign-in. A replace, so that Back does not open the sign-in again.
	const openApp = () => window.location.replace(returnPath())

	// Runs `next` after a success, and gives the message of the gateway on a
	// failure, or `undefined` after a success. The form stays disabled until the
	// next page or the second step replaces it.
	function finish(
		{ response, error }: { response: Response; error?: { message: string } },
		next = openApp,
	): string | undefined {
		if (response.ok) {
			leave(next)

			return undefined
		}

		return error?.message || intl.formatMessage(authMessages.loginFailed)
	}

	// A failed load refreshes too, and the form of the second step then loads its module again.
	function refreshWithSecondStep() {
		const refresh = () => router.refresh()

		loadSecondStep().then(refresh, refresh)
	}

	const handleSubmit: FormSubmitHandler<LoginValues> = async (values) => {
		try {
			const answer = await bifrost.POST('/auth/login', { body: values })

			// The refresh lets the server page select the second step or a redirect.
			// The module of the second step loads first, so the form shows with the new page.
			const formError = finish(
				answer,
				secondStep || answer.data?.pending ? refreshWithSecondStep : openApp,
			)

			return formError === undefined ? undefined : { formError }
		} catch {
			return { formError: intl.formatMessage(authMessages.unexpected) }
		}
	}

	// The gateway gives a challenge, the browser signs it with a passkey of the
	// user, and the gateway checks the result. A cancel in the browser throws.
	// Gives the message of a failure, or `undefined` after a success.
	async function signInWithPasskey(): Promise<string | undefined> {
		try {
			const { data: options } = await bifrost.POST('/auth/login/options')

			if (!options) return intl.formatMessage(authMessages.passkeySignInFailed)

			// The gateway passes the options of the browser API through, so its spec names no fields.
			const optionsJSON = options as PublicKeyCredentialRequestOptionsJSON

			const credential = await startAuthentication({ optionsJSON })

			return finish(await bifrost.POST('/auth/login/passkey', { body: credential }))
		} catch {
			return intl.formatMessage(authMessages.passkeySignInFailed)
		}
	}

	if (factors) {
		return (
			<AuthLayout>
				<SecondStep
					methods={secondFactorMethods(factors)}
					onVerified={openApp}
					onCancel={signOut}
					cancelLabel={intl.formatMessage(menuMessages.signOut)}
					// The refresh took the button of the sign-in, which had the focus.
					autoFocus={!opened}
					render={(title, form) => <AuthCard title={title}>{form}</AuthCard>}
				/>
			</AuthLayout>
		)
	}

	return (
		<AuthLayout>
			<Form<LoginValues>
				defaultValues={{ email: '', password: '' }}
				validate={{ email: email(intl) }}
				onSubmit={handleSubmit}
				disabled={leaving}
			>
				<AuthCard title={intl.formatMessage(authMessages.loginTitle)}>
					<FormError className="w-full" />

					<Suspense>
						<QueryNotice returnFocusTo={emailField} />
					</Suspense>

					<Field name="email" required>
						<Label>{intl.formatMessage(authMessages.email)}</Label>
						<Input ref={emailField} type="email" autoComplete="email" />
					</Field>

					<Field name="password" required>
						<Label>{intl.formatMessage(authMessages.password)}</Label>
						<PasswordInput autoComplete="current-password" />
						<Message />
						{passwordReset && (
							<Text className="text-right">
								<Link href="/forgot-password" underline>
									{intl.formatMessage(authMessages.forgotPassword)}
								</Link>
							</Text>
						)}
					</Field>

					<FormSubmit className="w-full">{intl.formatMessage(authMessages.signIn)}</FormSubmit>

					<PasskeyButton signIn={signInWithPasskey}>
						{intl.formatMessage(authMessages.signInWithPasskey)}
					</PasskeyButton>

					{providers.map((provider) => (
						<Button
							key={provider}
							type="button"
							variant="outline"
							className="w-full"
							// A full page load: the gateway answers with a redirect to the provider.
							onClick={() =>
								leave(() =>
									window.location.assign(oauthStartPath(provider, { returnTo: '/login' })),
								)
							}
						>
							{intl.formatMessage(continueWithMessage, {
								provider: signInProviderNames[provider],
							})}
						</Button>
					))}

					{registration && (
						<div className="text-center">
							<Text>
								{intl.formatMessage(authMessages.noAccount)}{' '}
								<Link href="/register" underline>
									{intl.formatMessage(authMessages.createOne)}
								</Link>
							</Text>
						</div>
					)}
				</AuthCard>
			</Form>
		</AuthLayout>
	)
}
