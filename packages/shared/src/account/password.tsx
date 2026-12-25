'use client'

import { Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { PasswordInput } from 'ui/password-input'
import { useIntl } from 'ui/primitives/intl'
import { newPasswordRules } from '../auth/form-validators'
import { useSetPassword } from './account-queries'
import { DialogForm } from './dialog-form'
import { SectionCard } from './section-card'

type PasswordValues = { currentPassword: string; password: string; confirmPassword: string }

/**
 * Card that changes the password of the signed-in user, or sets the first one
 * for an account that GitHub or Google made.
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
		<SectionCard
			title="Password"
			description={
				hasPassword
					? 'A new password signs you out everywhere else.'
					: 'You have no password. Set one to sign in with your email too.'
			}
			action={
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger>
						{hasPassword ? (
							<Button variant="plain" color="blue" aria-label="Change your password">
								<Icon icon={<Pencil />} />
							</Button>
						) : (
							<Button variant="solid" color="blue">
								Set
							</Button>
						)}
					</DialogTrigger>

					<DialogPanel>
						<DialogForm<PasswordValues>
							title={hasPassword ? 'Change your password' : 'Set a password'}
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
			}
		>
			{setPassword.isSuccess && (
				<Alert
					severity="success"
					title="Your new password is saved. You are signed out everywhere else."
				/>
			)}
		</SectionCard>
	)
}
