'use client'

import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { useSignOutElsewhere } from './account-queries'
import { SectionCard } from './section-card'

/**
 * Card that ends every other session of the signed-in user, such as the
 * session on a lost phone.
 *
 * @remarks
 * Each app has a session of its own. Thus the sign-out also ends the sessions
 * in the other apps, on this device too. It asks for confirmation first.
 */
export function OtherSessions() {
	const signOut = useSignOutElsewhere()
	const confirm = useConfirm()

	return (
		<SectionCard
			title="Other devices"
			description="Sign out on your other devices and in the other apps."
		>
			<Stack gap="md">
				{signOut.error && <Alert severity="error" title={signOut.error.message} />}

				{signOut.isSuccess && (
					<Alert severity="success" title="You are signed out everywhere else." />
				)}

				<Flex>
					<Button
						variant="solid"
						disabled={signOut.isPending}
						onClick={async () => {
							const confirmed = await confirm({
								title: 'Sign out everywhere else?',
								description: 'You stay signed in only here.',
								confirm: { label: 'Sign out', color: 'red' },
							})

							if (confirmed) signOut.mutate()
						}}
					>
						Sign out
					</Button>
				</Flex>
			</Stack>
		</SectionCard>
	)
}
