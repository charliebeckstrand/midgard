'use client'

import { LockKeyhole, Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { DateTime } from 'ui/date-time'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { PasswordInput } from 'ui/password-input'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { newPasswordRules } from '../auth/form-validators'
import { useRemovePassword, useSetPassword } from './account-queries'
import { dayFormat } from './date-format'
import { DialogForm } from './dialog-form'
import { ItemActions } from './item-actions'
import { RemoveButton } from './remove-button'
import { SectionCard } from './section-card'

type PasswordValues = { currentPassword: string; password: string; confirmPassword: string }

type PasswordProps = {
	hasPassword: boolean
	/** When the user last set the password. `null` when the gateway does not know. */
	changedAt: string | null
	/** Whether the user has a passkey. Only then can they remove the password. */
	hasPasskey: boolean
}

/**
 * Card of the password of the signed-in user. A list item changes or removes the password.
 * An account that GitHub or Google made can have none, and a button adds it.
 *
 * @remarks
 * A new password in place of the old one needs the current password. A new password
 * and a removal sign the user out everywhere else.
 */
export function Password({ hasPassword, changedAt, hasPasskey }: PasswordProps) {
	const intl = useIntl()
	const router = useRouter()
	const setPassword = useSetPassword()
	const removePassword = useRemovePassword()
	const [open, setOpen] = useState(false)
	const [closing, startClosing] = useTransition()

	return (
		<SectionCard title="Password">
			<Stack gap="md">
				{setPassword.isSuccess && (
					<Alert
						severity="success"
						title="Your new password is saved. You are signed out everywhere else."
					/>
				)}

				{removePassword.isSuccess && (
					<Alert
						severity="success"
						title="Your password is removed. You are signed out everywhere else."
					/>
				)}

				{removePassword.error && <Alert severity="error" title={removePassword.error.message} />}

				<Dialog open={open} onOpenChange={setOpen}>
					{hasPassword ? (
						<List
							items={[{ id: 'password' }]}
							getKey={(item) => item.id}
							variant="outline"
							aria-label="Password"
						>
							{() => (
								<ListItem
									prefix={<Icon icon={<LockKeyhole />} />}
									suffix={
										<ItemActions>
											<DialogTrigger>
												<Button
													variant="plain"
													color="blue"
													size="sm"
													aria-label="Change your password"
												>
													<Icon icon={<Pencil />} />
												</Button>
											</DialogTrigger>
											{hasPasskey && (
												<RemoveButton
													label="Remove your password"
													title="Remove your password?"
													description="You then sign in with a passkey. You are signed out everywhere else."
													loading={removePassword.isPending}
													onRemove={() => {
														setPassword.reset()

														removePassword.mutate()
													}}
												/>
											)}
										</ItemActions>
									}
								>
									<ListLabel>Your password</ListLabel>
									{changedAt && (
										<ListDescription>
											Last changed <DateTime value={changedAt} format={dayFormat} />
										</ListDescription>
									)}
								</ListItem>
							)}
						</List>
					) : (
						<>
							<Text tone="muted">No passwords added.</Text>

							<Flex>
								<DialogTrigger>
									<Button
										variant="solid"
										color="blue"
										aria-label="Add a password"
										// The removal took the button that had the focus. The refresh can come before it ends.
										autoFocus={!removePassword.isIdle}
									>
										Add
									</Button>
								</DialogTrigger>
							</Flex>
						</>
					)}

					<DialogPanel>
						<DialogForm<PasswordValues>
							title={hasPassword ? 'Change your password' : 'Add a password'}
							description="A new password signs you out everywhere else."
							defaultValues={{ currentPassword: '', password: '', confirmPassword: '' }}
							validate={newPasswordRules(intl)}
							save={async ({ currentPassword, password }) => {
								removePassword.reset()

								await setPassword.mutateAsync({
									password,
									current_password: hasPassword ? currentPassword : undefined,
								})

								// The button that opened the dialog can go away with the refresh. One
								// commit closes the dialog too, so the focus returns to the button
								// that takes its place.
								startClosing(() => {
									router.refresh()

									setOpen(false)
								})
							}}
							refusedField={{
								password_rejected: 'currentPassword',
								password_breached: 'password',
							}}
							submitLabel="Save"
							closing={closing}
						>
							{hasPassword && (
								<Field name="currentPassword" required>
									<Label>Current password</Label>
									<PasswordInput autoComplete="current-password" />
								</Field>
							)}

							<Field name="password" required>
								<Label>New password</Label>
								<PasswordInput autoComplete="new-password" />
							</Field>

							<Field name="confirmPassword" required>
								<Label>Confirm password</Label>
								<PasswordInput autoComplete="new-password" />
							</Field>
						</DialogForm>
					</DialogPanel>
				</Dialog>
			</Stack>
		</SectionCard>
	)
}
