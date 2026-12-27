'use client'

import { KeyRound } from 'lucide-react'
import { Button } from 'ui/button'
import { DateTime } from 'ui/date-time'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { latestError } from '../providers'
import type { Passkey } from './account-api'
import { useAddPasskey, useRemovePasskey } from './account-queries'
import { dayFormat } from './date-format'
import { ItemActions } from './item-actions'
import { RemoveButton } from './remove-button'
import { RenamePasskey } from './rename-passkey'
import { Section } from './section'

type PasskeysProps = {
	passkeys: Passkey[]
}

/**
 * The passkeys of the signed-in user, in the card of the two-factor authentication.
 *
 * @remarks
 * The user owns the passkeys, and no admin can change them. A removal asks for
 * confirmation first.
 */
export function Passkeys({ passkeys }: PasskeysProps) {
	const add = useAddPasskey()
	const remove = useRemovePasskey()

	return (
		<Section
			title="Passkeys"
			description={
				passkeys.length === 0
					? 'You have no passkeys. A passkey signs you in with your device.'
					: undefined
			}
			error={latestError(add, remove)}
			action={
				<Button
					variant="solid"
					color="blue"
					aria-label="Add a passkey"
					disabled={add.isPending}
					onClick={() => add.mutate()}
				>
					Add
				</Button>
			}
		>
			{/* The list stays while it is empty, so that it can move the focus of the last row that goes. */}
			<List
				items={passkeys}
				getKey={(passkey) => passkey.id}
				variant="outline"
				keepFocusOnRemove
				className={passkeys.length === 0 ? 'hidden' : undefined}
				aria-label="Passkeys"
			>
				{(passkey, index) => {
					const label = passkey.name ?? `Passkey ${index + 1}`

					return (
						<ListItem
							prefix={<Icon icon={<KeyRound />} />}
							suffix={
								<ItemActions>
									<RenamePasskey passkey={passkey} label={label} />
									<RemoveButton
										label={`Remove ${label}`}
										title="Remove this passkey?"
										description="You cannot sign in with this passkey after you remove it."
										// One removal at a time, so that no error of an earlier one is lost.
										loading={remove.isPending}
										onRemove={() => remove.mutate(passkey.id)}
									/>
								</ItemActions>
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
		</Section>
	)
}
