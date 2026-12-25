'use client'

import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { Stack } from 'ui/structure/stack'
import { useSignOutElsewhere } from './account-queries'
import { Section } from './section'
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
		<SectionCard title="Other devices">
			<Stack gap="lg">
				{signOut.error && <Alert severity="error" title={signOut.error.message} />}

				{signOut.isSuccess && (
					<Alert severity="success" title="You are signed out everywhere else." />
				)}

				<Section
					title="Sign out everywhere else"
					description="Ends your sign-ins on other devices and in the other apps."
					action={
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
					}
				/>
			</Stack>
		</SectionCard>
	)
}
