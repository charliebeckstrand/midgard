import { bifrost, getSignInProviders, requireGateway, requireSession } from 'auth'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Heading } from 'ui/heading'
import { Stack } from 'ui/structure/stack'
import { TabListSkeleton } from 'ui/tabs'
import { TextSkeleton } from 'ui/text'
import { seed } from '../queries'
import type { Factors, Identity, Passkey } from './account-api'
import { AccountClient } from './account-client'
import { accountTab, accountTabPath } from './account-tab'
import type { Activity } from './activity-table'
import { SectionCard } from './section-card'

/** The `metadata` of {@link AccountPage}. */
export const accountMetadata: Metadata = { title: 'Account' }

/**
 * Fetches the passkeys of the signed-in user from the gateway, server-side.
 *
 * @internal
 * @returns The passkey list. A failed read throws.
 */
async function getPasskeys(): Promise<Passkey[]> {
	const body = await requireGateway('/auth/passkeys', () => bifrost.GET('/auth/passkeys'))

	return body?.data ?? []
}

/**
 * Whether the signed-in user can sign in with a password, and when they last
 * set it, from the gateway, server-side.
 *
 * @internal
 * @returns The answer. A failed read throws.
 */
async function getPassword() {
	const account = await requireGateway('/auth/account', () => bifrost.GET('/auth/account'))

	return {
		hasPassword: account?.has_password ?? false,
		passwordChangedAt: account?.password_changed_at ?? null,
	}
}

const noFactors: Factors = {
	enabled: false,
	email: false,
	passkeys: 0,
	totp: false,
	recovery_codes: 0,
}

/**
 * Fetches the second factors of the signed-in user from the gateway, server-side.
 *
 * @internal
 * @returns The factors. A failed read throws, so an outage does not show "no second factor".
 */
async function getFactors(): Promise<Factors> {
	const factors = await requireGateway('/auth/mfa', () => bifrost.GET('/auth/mfa'))

	return factors ?? noFactors
}

/**
 * Fetches the GitHub and Google accounts of the signed-in user from the
 * gateway, server-side.
 *
 * @internal
 * @returns The accounts. A failed read throws.
 */
async function getIdentities(): Promise<Identity[]> {
	const body = await requireGateway('/auth/oauth/identities', () =>
		bifrost.GET('/auth/oauth/identities'),
	)

	return body?.identities ?? []
}

/**
 * Fetches the recent activity of the signed-in user from the gateway, server-side.
 *
 * @internal
 * @returns The events, newest first. A failed read throws.
 */
async function getActivity(): Promise<Activity[]> {
	const body = await requireGateway('/auth/activity', () => bifrost.GET('/auth/activity'))

	return body?.data ?? []
}

/** Props for {@link AccountPage}. */
export type AccountPageProps = {
	/**
	 * The search params of the page. `?tab=security` opens the security tab, and
	 * so does the `?error=<code>` that a refused connect comes back with.
	 */
	searchParams: Promise<{ tab?: string | string[]; error?: string | string[] }>
	/**
	 * Let the user connect a GitHub or Google account. Turn it on in an app whose
	 * sign-in page shows the providers. Without it, the page shows only the
	 * accounts that are already connected, which the user can disconnect.
	 *
	 * @defaultValue false
	 */
	connect?: boolean
}

/**
 * Reads the session and the account data, and renders the account page.
 *
 * @internal
 */
async function Account({ searchParams, connect = false }: AccountPageProps) {
	const { tab: tabParam, error } = await searchParams

	const { user } = await requireSession(accountTabPath(accountTab({ tab: tabParam, error })))

	const [password, passkeys, factors, identities, activity, providers] = await Promise.all([
		getPassword(),
		getPasskeys(),
		getFactors(),
		getIdentities(),
		getActivity(),
		connect ? getSignInProviders() : [],
	])

	return (
		<AccountClient
			user={user}
			{...password}
			passkeys={seed(passkeys)}
			factors={seed(factors)}
			identities={seed(identities)}
			activity={activity}
			providers={providers}
			connectError={typeof error === 'string' ? error : undefined}
		/>
	)
}

/**
 * The header, the tabs, and the cards of the profile tab while the data loads.
 * The page opens on that tab by default. The skeletons are `aria-hidden`, so the region is
 * `aria-busy` (CONVENTIONS §3.7).
 *
 * @internal
 */
function AccountLoading() {
	return (
		<Stack gap="xl" aria-busy="true">
			<Heading>Account</Heading>

			<Stack gap="lg">
				<TabListSkeleton tabs={2} />

				<Stack gap="xl" className="pt-6">
					{['Your details', 'Your data'].map((title) => (
						<SectionCard key={title} title={title}>
							<TextSkeleton />
						</SectionCard>
					))}
				</Stack>
			</Stack>
		</Stack>
	)
}

/**
 * Account page of each signed-in user, which each app behind the gateway with a sign-in shows at
 * `/account`. The gateway sends a refused connect back to that path.
 *
 * @remarks
 * `requireSession` checks the session, and sends a guest to `/login`, which
 * opens the page again after the sign-in. A layout that calls `requireSession`
 * first sends the guest with no path, as in admin. The page
 * reads it in the boundary, so a navigation to the page shows the skeleton at
 * once. The gateway checks the session of each read and each change itself.
 * A change to how the user signs in can need the second step, so the app
 * mounts a `SecondStepDialog`. {@link AccountFrame} mounts one.
 */
export function AccountPage(props: AccountPageProps) {
	return (
		<Suspense fallback={<AccountLoading />}>
			<Account {...props} />
		</Suspense>
	)
}
