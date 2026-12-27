'use client'

import type { SignInProvider, User } from 'auth'
import { useSearchParams } from 'next/navigation'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Heading } from 'ui/heading'
import { Stack } from 'ui/structure/stack'
import { Tab, TabContent, TabContents, TabList, Tabs } from 'ui/tabs'
import type { Seed } from '../queries'
import type { Factors, Identity, Passkey } from './account-api'
import { useFactors, useIdentities, usePasskeys, useSendVerificationEmail } from './account-queries'
import type { AccountTab } from './account-tab'
import { accountTab, accountTabPath } from './account-tab'
import type { Activity } from './activity-table'
import { ActivityTable } from './activity-table'
import { ConnectedAccounts } from './connected-accounts'
import { OtherSessions } from './other-sessions'
import { Passkeys } from './passkeys'
import { Password } from './password'
import { SectionCard } from './section-card'
import { TwoStep } from './two-step'
import { YourData } from './your-data'
import { YourDetails } from './your-details'

type AccountClientProps = {
	user: User
	/** Whether the user can sign in with a password. */
	hasPassword: boolean
	/** When the user last set the password. `null` when the gateway does not know. */
	passwordChangedAt: string | null
	passkeys: Seed<Passkey[]>
	factors: Seed<Factors>
	identities: Seed<Identity[]>
	/** The recent activity of the user, newest first. */
	activity: Activity[]
	/** The providers that the user can connect. */
	providers: SignInProvider[]
	/** The `?error=` code that a connect came back with, if any. */
	connectError?: string
}

/**
 * Account page, in two tabs. Profile has the name, the email, and the data of
 * the signed-in user. Security has everything about the sign-in: the password, the second
 * step, the GitHub and Google accounts, the other sessions, and the recent
 * activity. The notice of an email that is not verified shows above both tabs.
 * The menu of the app holds sign-out.
 *
 * @remarks
 * The server page seeds the `usePasskeys`, `useFactors`, and `useIdentities`
 * queries. This component reads them, and not the security tab, because a
 * hidden tab reads nothing, and a seeded query with no reader loses its data.
 * The gateway accepts a change of the sign-in only soon after the
 * sign-in. After that, the `SecondStepDialog` asks the user to confirm that it is them.
 *
 * A tab that the user opened stays mounted, so a switch of the tabs keeps the
 * setup of an authenticator app. New recovery codes go away with the switch, as
 * they do when the user leaves the page. The address holds the tab, so a refresh
 * opens the same tab.
 */
export function AccountClient({
	user,
	hasPassword,
	passwordChangedAt,
	passkeys: initialPasskeys,
	factors: initialFactors,
	identities: initialIdentities,
	activity,
	providers,
	connectError,
}: AccountClientProps) {
	const { data: passkeys } = usePasskeys(initialPasskeys)
	const { data: factors } = useFactors(initialFactors)
	const { data: identities } = useIdentities(initialIdentities)
	const sendLink = useSendVerificationEmail()
	const params = useSearchParams()
	const tab = accountTab({ tab: params.get('tab'), error: params.get('error') })
	const admin = user.roles.includes('admin')

	return (
		<Stack gap="xl">
			<Heading>Account</Heading>

			{!user.is_verified && (
				<Alert
					severity="warning"
					variant="soft"
					title="Your email is not verified."
					description={
						sendLink.isSuccess
							? 'We sent you a new link. Open it to verify your email.'
							: 'Open the link that we sent you when you signed up, or get a new one.'
					}
					actions={
						<Button disabled={sendLink.isPending} onClick={() => sendLink.mutate()}>
							Send a new link
						</Button>
					}
				/>
			)}

			{!user.is_verified && sendLink.error && (
				<Alert severity="error" title={sendLink.error.message} />
			)}

			<Tabs
				value={tab}
				onValueChange={(value) =>
					window.history.replaceState(null, '', accountTabPath(value as AccountTab))
				}
			>
				<TabList aria-label="Account">
					<Tab value="profile">Profile</Tab>
					<Tab value="security">Security</Tab>
				</TabList>

				<TabContents mount="lazy" className="pt-6">
					<TabContent value="profile">
						<Stack gap="xl">
							<YourDetails user={user} />

							<YourData admin={admin} />
						</Stack>
					</TabContent>

					<TabContent value="security">
						<Stack gap="xl">
							<Password
								hasPassword={hasPassword}
								changedAt={passwordChangedAt}
								hasPasskey={passkeys.length > 0}
							/>

							<TwoStep factors={factors} admin={admin}>
								<Passkeys passkeys={passkeys} />
							</TwoStep>

							<ConnectedAccounts
								providers={providers}
								identities={identities}
								connectError={connectError}
							/>

							<OtherSessions />

							<SectionCard title="Recent activity">
								<ActivityTable activity={activity} />
							</SectionCard>
						</Stack>
					</TabContent>
				</TabContents>
			</Tabs>
		</Stack>
	)
}
