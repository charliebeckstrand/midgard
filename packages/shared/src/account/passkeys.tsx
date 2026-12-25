'use client'

import { KeyRound } from 'lucide-react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { DateTime } from 'ui/date-time'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Flex } from 'ui/structure/flex'
import { latestError } from '../providers'
import type { Seed } from '../queries'
import type { Passkey } from './account-api'
import { useAddPasskey, usePasskeys, useRemovePasskey } from './account-queries'
import { dateFormat } from './date-format'
import { Section } from './section'

type PasskeysProps = {
	/** The passkeys that the server page read. */
	passkeys: Seed<Passkey[]>
}

/**
 * The passkeys of the signed-in user, in the card of the two-step sign-in.
 *
 * @remarks
 * The user owns the passkeys, and no admin can change them. A removal asks for
 * confirmation first.
 */
export function Passkeys({ passkeys: initialPasskeys }: PasskeysProps) {
	const { data: passkeys } = usePasskeys(initialPasskeys)
	const add = useAddPasskey()
	const remove = useRemovePasskey()
	const confirm = useConfirm()

	const error = latestError(add, remove)

	return (
		<Section
			title="Passkeys"
			description={
				passkeys.length === 0
					? 'You have no passkeys. A passkey signs you in with your device.'
					: undefined
			}
		>
			{error && <Alert severity="error" title={error.message} />}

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
				<Button variant="solid" color="blue" disabled={add.isPending} onClick={() => add.mutate()}>
					Add
				</Button>
			</Flex>
		</Section>
	)
}
