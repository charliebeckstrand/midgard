'use client'

import type { User } from 'auth'
import { KeyRound } from 'lucide-react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { DateTime } from 'ui/date-time'
import { Heading } from 'ui/heading'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { latestError } from '../providers'
import type { Seed } from '../queries'
import type { Factors, Identity, Passkey, Provider } from './account-api'
import {
	useAddPasskey,
	useFactors,
	usePasskeys,
	useRemovePasskey,
	useSendVerificationEmail,
} from './account-queries'
import type { Activity } from './activity-table'
import { ActivityTable } from './activity-table'
import { ConnectedAccounts } from './connected-accounts'
import { dateFormat } from './date-format'
import { Section } from './section'
import { SectionCard } from './section-card'
import { TwoStep } from './two-step'
import { YourData } from './your-data'

type AccountClientProps = {
	user: User
	passkeys: Seed<Passkey[]>
	factors: Seed<Factors>
	identities: Seed<Identity[]>
	/** The recent activity of the user, newest first. */
	activity: Activity[]
	/** The providers that the user can connect. */
	providers: Provider[]
	/** The `?error=` code that a connect came back with, if any. */
	connectError?: string
}

/**
 * Account page: the name and the email of the signed-in user, the email notice, the passkeys, authenticator app, recovery
 * codes, GitHub and Google accounts, recent activity, and data of the user.
 * The menu of the app holds sign-out.
 *
 * @remarks
 * The server page seeds the `usePasskeys`, `useFactors`, and `useIdentities` queries. The user owns the passkeys,
 * and no admin can change them. The gateway accepts a change only soon after
 * the sign-in, and shows why when it refuses. A removal asks for confirmation
 * first.
 */
export function AccountClient({
	user,
	passkeys: initialPasskeys,
	factors: initialFactors,
	identities,
	activity,
	providers,
	connectError,
}: AccountClientProps) {
	const { data: passkeys } = usePasskeys(initialPasskeys)
	const { data: factors } = useFactors(initialFactors)
	const add = useAddPasskey()
	const remove = useRemovePasskey()
	const sendLink = useSendVerificationEmail()
	const confirm = useConfirm()

	const error = latestError(add, remove, sendLink)

	return (
		<Stack gap="xl">
			<Stack gap="xs">
				<Heading>Account</Heading>

				<Text tone="muted" className="wrap-anywhere">
					{user.name ? `${user.name} · ${user.email}` : user.email}
				</Text>
			</Stack>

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

			{error && <Alert severity="error" title={error.message} />}

			<TwoStep factors={factors} admin={user.roles.includes('admin')}>
				<Section
					title="Passkeys"
					description={
						passkeys.length === 0
							? 'You have no passkeys. A passkey signs you in with your device.'
							: undefined
					}
				>
					{passkeys.length > 0 && (
						<List
							items={passkeys}
							getKey={(passkey) => passkey.id}
							variant="outline"
							aria-label="Passkeys"
						>
							{(passkey, index) => (
								<ListItem
									prefix={<Icon icon={<KeyRound />} />}
									suffix={
										<Button
											variant="plain"
											color="red"
											size="sm"
											disabled={remove.isPending}
											onClick={async () => {
												const confirmed = await confirm({
													title: 'Remove this passkey?',
													description: 'You cannot sign in with this passkey after you remove it.',
													confirm: { label: 'Remove', color: 'red' },
												})

												if (confirmed) remove.mutate(passkey.id)
											}}
										>
											Remove
										</Button>
									}
								>
									<ListLabel>Passkey {index + 1}</ListLabel>
									<ListDescription>
										Added <DateTime value={passkey.created_at} format={dateFormat} />
									</ListDescription>
								</ListItem>
							)}
						</List>
					)}
					<Flex>
						<Button
							variant="solid"
							color="blue"
							disabled={add.isPending}
							onClick={() => add.mutate()}
						>
							Add
						</Button>
					</Flex>
				</Section>
			</TwoStep>

			<ConnectedAccounts
				providers={providers}
				identities={identities}
				connectError={connectError}
			/>

			<SectionCard title="Recent activity">
				<ActivityTable activity={activity} />
			</SectionCard>

			<YourData admin={user.roles.includes('admin')} />
		</Stack>
	)
}
