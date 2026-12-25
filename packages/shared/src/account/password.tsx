'use client'

import { LockKeyhole, Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { List, ListItem, ListLabel } from 'ui/list'
import { PasswordInput } from 'ui/password-input'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { newPasswordRules } from '../auth/form-validators'
import { useSetPassword } from './account-queries'
import { DialogForm } from './dialog-form'
import { SectionCard } from './section-card'

type PasswordValues = { currentPassword: string; password: string; confirmPassword: string }

/**
 * Card of the password of the signed-in user: a list item that changes it, or a
 * button that adds the first one, for an account that GitHub or Google made.
 *
 * @remarks
 * A change needs the current password. Both sign the user out everywhere else.
 */
export function Password({ hasPassword }: { hasPassword: boolean }) {
	const intl = useIntl()
	const router = useRouter()
	const setPassword = useSetPassword()
	const [open, setOpen] = useState(false)

	return (
		<SectionCard title="Password">
			<Stack gap="md">
				{setPassword.isSuccess && (
					<Alert
						severity="success"
						title="Your new password is saved. You are signed out everywhere else."
					/>
				)}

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
									}
								>
									<ListLabel>Your password</ListLabel>
								</ListItem>
							)}
						</List>
					) : (
						<>
							<Text tone="muted">No passwords added.</Text>

							<Flex>
								<DialogTrigger>
									<Button variant="solid" color="blue" aria-label="Add a password">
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
								await setPassword.mutateAsync({
									password,
									current_password: hasPassword ? currentPassword : undefined,
								})

								router.refresh()

								setOpen(false)
							}}
							submitLabel="Save"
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
