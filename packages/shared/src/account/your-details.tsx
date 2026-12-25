'use client'

import type { Schema, User } from 'auth'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { useIntl } from 'ui/primitives/intl'
import { Divider } from 'ui/structure/divider'
import { Stack } from 'ui/structure/stack'
import { email as emailRule } from '../auth/form-validators'
import { useConfirmEmailChange, useStartEmailChange, useUpdateName } from './account-queries'
import { DialogForm } from './dialog-form'
import { Section } from './section'
import { SectionCard } from './section-card'

type DetailsValues = { name: string; email: string }

type CodeValues = { code: string; currentCode: string }

const removeSpaces = (code: string) => code.replace(/\s/g, '')

/** Attributes of a field for a code that comes by email. */
const codeInput = { inputMode: 'numeric', autoComplete: 'one-time-code' } as const

/**
 * Card of the name and the email of the signed-in user, with one dialog that
 * edits both.
 *
 * @remarks
 * A new name saves at once. A new email saves after the user types the code
 * that the gateway sends to it. When the session did not pass a second step,
 * the current email gets a code too, and the dialog asks for both.
 */
export function YourDetails({ user }: { user: User }) {
	const [open, setOpen] = useState(false)

	return (
		<SectionCard
			title="Your details"
			action={
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger>
						<Button variant="solid" color="blue">
							Edit
						</Button>
					</DialogTrigger>

					<DialogPanel height="fit">
						<EditDetails user={user} onDone={() => setOpen(false)} />
					</DialogPanel>
				</Dialog>
			}
		>
			<Stack gap="lg">
				<Section title="Name" description={user.name || 'No name'} />

				<Divider soft />

				<Section title="Email" description={<span className="wrap-anywhere">{user.email}</span>} />
			</Stack>
		</SectionCard>
	)
}

/**
 * The two steps of the dialog: the fields, and the codes of a new email. The
 * panel unmounts it on a close, so each open starts at the fields.
 *
 * @internal
 */
function EditDetails({ user, onDone }: { user: User; onDone: () => void }) {
	const intl = useIntl()
	const router = useRouter()
	const updateName = useUpdateName()
	const startChange = useStartEmailChange()
	const confirmChange = useConfirmEmailChange()

	const [values, setValues] = useState<DetailsValues>({ name: user.name ?? '', email: user.email })
	// The email change that waits for its codes, if any.
	const [change, setChange] = useState<Schema<'EmailChange'>>()

	async function save(next: DetailsValues) {
		const name = next.name.trim() || null
		const email = next.email.trim()

		if (name !== user.name) {
			await updateName.mutateAsync(name)

			// The server reads the name and the email, also those in the menu of the app.
			router.refresh()
		}

		if (email === user.email) return onDone()

		setChange(await startChange.mutateAsync(email))

		// The step back shows what the user typed.
		setValues({ ...next, email })
	}

	async function confirm({ code, currentCode }: CodeValues) {
		await confirmChange.mutateAsync({
			code: removeSpaces(code),
			current_code: change?.current_code_required ? removeSpaces(currentCode) : undefined,
		})

		router.refresh()

		onDone()
	}

	if (change) {
		return (
			<DialogForm<CodeValues>
				key="codes"
				title="Check your email"
				description={
					change.current_code_required
						? 'We sent a code to your new email, and another one to your current email.'
						: 'We sent a code to your new email.'
				}
				defaultValues={{ code: '', currentCode: '' }}
				save={confirm}
				submitLabel="Change email"
				back={
					<Button type="button" variant="plain" onClick={() => setChange(undefined)}>
						Back
					</Button>
				}
			>
				<Field name="code" required>
					<Label className="wrap-anywhere">Code sent to {values.email}</Label>
					<Input {...codeInput} autoFocus />
				</Field>

				{change.current_code_required && (
					<Field name="currentCode" required>
						<Label className="wrap-anywhere">Code sent to {user.email}</Label>
						<Input {...codeInput} />
					</Field>
				)}
			</DialogForm>
		)
	}

	return (
		<DialogForm<DetailsValues>
			key="details"
			title="Edit your details"
			defaultValues={values}
			validate={{ email: emailRule(intl) }}
			save={save}
			submitLabel="Save"
		>
			<Field name="name">
				<Label>Name</Label>
				<Input autoComplete="name" maxLength={255} />
			</Field>

			<Field name="email" required>
				<Label>Email</Label>
				<Input type="email" autoComplete="email" />
			</Field>
		</DialogForm>
	)
}
