'use client'

import type { SignInProvider } from 'auth'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Stack } from 'ui/structure/stack'
import { ensureRecentSignIn, ensureSecondStep, oauthStartPath, signInProviderNames } from '../auth'
import type { Identity } from './account-api'
import { useUnlinkIdentity } from './account-queries'
import { accountTabPath } from './account-tab'
import { SectionCard } from './section-card'

type ConnectedAccountsProps = {
	/** The providers that the user can connect. An app whose sign-in has no provider gives none. */
	providers: SignInProvider[]
	identities: Identity[]
	/** The `?error=` code that a connect came back with, if any. */
	connectError?: string
}

/** The messages of the `?error=` codes that a connect comes back with. */
const connectErrors: Record<string, string> = {
	identity_in_use: 'That account is connected to another user.',
	provider_linked: 'Disconnect your other account of that provider first.',
	sign_in_again: 'Sign in again to connect an account.',
	second_step_required: 'Confirm that it is you to connect an account.',
	email_unverified: 'Verify your email to connect an account.',
	oauth_unavailable: 'That sign-in method is not available.',
	oauth_failed: 'Connecting the account did not complete. Try again.',
}

/**
 * Card of the GitHub and Google accounts of the signed-in user.
 *
 * @remarks
 * "Connect" leaves the app for the provider, and the gateway sends the browser
 * back to the security tab, or to `/account?error=<code>` when the connect fails.
 * The gateway accepts a connect or a disconnect only with a verified email, soon
 * after the sign-in or a confirmation, and after the second step. It keeps the
 * last way to sign in. Before a connect, the page asks for each proof that the
 * session lacks. A disconnect asks for confirmation first.
 */
export function ConnectedAccounts({ providers, identities, connectError }: ConnectedAccountsProps) {
	const unlink = useUnlinkIdentity()
	const confirm = useConfirm()

	// A provider that the user cannot connect still shows while an account of it is connected.
	const shown = [
		...new Set<SignInProvider>([...providers, ...identities.map((identity) => identity.provider)]),
	]

	if (shown.length === 0) return null

	const connectMessage = connectError && (connectErrors[connectError] ?? connectErrors.oauth_failed)

	// The message is about the last connect, so a disconnect replaces it with its own error, if any.
	const error = unlink.isIdle ? connectMessage : unlink.error?.message

	return (
		<SectionCard
			title="Connected accounts"
			description={
				providers.length > 0
					? 'Sign in with one of these accounts in place of your password.'
					: undefined
			}
		>
			<Stack gap="md">
				{error && <Alert severity="error" title={error} />}

				<List
					items={shown}
					getKey={(provider) => provider}
					variant="outline"
					keepFocusOnRemove
					aria-label="Connected accounts"
				>
					{(provider) => {
						const identity = identities.find((item) => item.provider === provider)

						return (
							<ListItem
								suffix={
									identity ? (
										<Button
											variant="flush"
											// Its block padding stays, so the row keeps its height.
											className="my-0"
											color="red"
											size="sm"
											aria-label={`Disconnect ${signInProviderNames[provider]}`}
											// A loading button keeps the focus.
											loading={unlink.isPending}
											onClick={async () => {
												const confirmed = await confirm({
													title: `Disconnect ${signInProviderNames[provider]}?`,
													description:
														'You cannot sign in with this account after you disconnect it.',
													confirm: { label: 'Disconnect', color: 'red' },
												})

												if (confirmed) unlink.mutate(provider)
											}}
										>
											Disconnect
										</Button>
									) : (
										<Button
											variant="flush"
											// Its block padding stays, so the row keeps its height.
											className="my-0"
											color="green"
											size="sm"
											aria-label={`Connect ${signInProviderNames[provider]}`}
											// A full page load: the gateway answers with a redirect to the provider.
											onClick={async () => {
												if (!(await ensureSecondStep()) || !(await ensureRecentSignIn())) return

												window.location.assign(
													oauthStartPath(provider, {
														link: true,
														returnTo: accountTabPath('security'),
													}),
												)
											}}
										>
											Connect
										</Button>
									)
								}
							>
								<ListLabel>{signInProviderNames[provider]}</ListLabel>
								<ListDescription>
									{identity ? (identity.email ?? 'Connected') : 'Not connected'}
								</ListDescription>
							</ListItem>
						)
					}}
				</List>
			</Stack>
		</SectionCard>
	)
}
