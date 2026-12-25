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
import type { Passkey } from './account-api'
import { useAddPasskey, useRemovePasskey } from './account-queries'
import { RenamePasskey } from './rename-passkey'
import { Section } from './section'

/** A day is enough for a passkey, and it fits next to the buttons on a phone. */
const dayFormat = { dateStyle: 'medium' } as const

type PasskeysProps = {
	passkeys: Passkey[]
}

/**
 * The passkeys of the signed-in user, in the card of the two-step sign-in.
 *
 * @remarks
 * The user owns the passkeys, and no admin can change them. A removal asks for
 * confirmation first.
 */
export function Passkeys({ passkeys }: PasskeysProps) {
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
					{(passkey, index) => {
						const label = passkey.name ?? `Passkey ${index + 1}`

						return (
							<ListItem
								prefix={<Icon icon={<KeyRound />} />}
								suffix={
									<Flex
										direction={{ initial: 'col', sm: 'row' }}
										gap="xs"
										className="density-set-[0.5,0.75,1,1.25,1.5]/[--touch-target-gap-y]"
									>
										<RenamePasskey passkey={passkey} label={label} />
										<Button
											variant="plain"
											aria-label={`Remove ${label}`}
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
									</Flex>
								}
							>
								<ListLabel>{label}</ListLabel>
								<ListDescription>
									Added <DateTime value={passkey.created_at} format={dayFormat} />
								</ListDescription>
								<ListDescription>
									{passkey.last_used_at ? (
										<>
											Last used <DateTime value={passkey.last_used_at} format={dayFormat} />
										</>
									) : (
										'Not used yet'
									)}
								</ListDescription>
							</ListItem>
						)
					}}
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
