'use client'

import type { User } from 'auth'
import { Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { Input } from 'ui/input'
import { useIntl } from 'ui/primitives/intl'
import { Divider } from 'ui/structure/divider'
import { Stack } from 'ui/structure/stack'
import { RequestError } from '../auth'
import { CodeInput } from '../auth/code-input'
import { email as emailRule } from '../auth/form-validators'
import { useConfirmEmailChange, useStartEmailChange, useUpdateName } from './account-queries'
import { DialogForm } from './dialog-form'
import { Section } from './section'
import { SectionCard } from './section-card'

type DetailsValues = { name: string; email: string }

type EditDetailsProps = {
	user: User
	/** The new email that the gateway sent a code to last. */
	sentTo: string | undefined
	onSent: (email: string) => void
	/** Runs after everything is saved. */
	onDone: () => void
}

type CodeValues = { code: string }

/**
 * Card of the name and the email of the signed-in user, with one dialog that
 * edits both.
 *
 * @remarks
 * A new name saves at once. A new email saves after the user types the code
 * that the gateway sends to it. The old email then gets a link that undoes the
 * change. The card keeps the email that has a code, so a user who closed the
 * dialog or went back can still type a code that is in the inbox.
 */
export function YourDetails({ user }: { user: User }) {
	const [open, setOpen] = useState(false)
	const [sentTo, setSentTo] = useState<string>()

	return (
		<SectionCard
			title="Your details"
			action={
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger>
						{/* The padding takes no room, so the title is as high as in the other cards. */}
						<Button variant="flush" color="blue" aria-label="Edit your details">
							<Icon icon={<Pencil />} />
						</Button>
					</DialogTrigger>

					<DialogPanel height="fit">
						<EditDetails
							user={user}
							sentTo={sentTo}
							onSent={setSentTo}
							onDone={() => setOpen(false)}
						/>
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
 * The two steps of the dialog: the fields, and the code of a new email. The
 * panel unmounts it on a close, so each open starts at the fields.
 *
 * @internal
 */
function EditDetails({ user, sentTo, onSent, onDone }: EditDetailsProps) {
	const intl = useIntl()
	const router = useRouter()
	const updateName = useUpdateName()
	const startChange = useStartEmailChange()
	const confirmChange = useConfirmEmailChange()

	const [values, setValues] = useState<DetailsValues>({ name: user.name ?? '', email: user.email })
	const [step, setStep] = useState<'details' | 'code'>('details')
	// Why the gateway sent no new code, when the last one can be too old.
	const [notice, setNotice] = useState<string>()

	/** Sends a code to the email, or keeps the last one when the gateway sends no other for now. */
	async function sendCode(email: string) {
		setNotice(undefined)

		try {
			await startChange.mutateAsync(email)

			onSent(email)
		} catch (error) {
			if (!(error instanceof RequestError) || sentTo !== email) throw error

			// The daily limit says nothing about the age of the last code, so the step
			// also shows the message. The limit of a minute means that the code works.
			if (error.code === 'too_many_emails') setNotice(error.message)
			else if (error.code !== 'email_recently_sent') throw error
		}
	}

	async function save(next: DetailsValues) {
		const name = next.name.trim() || null
		const email = next.email.trim()

		if (name !== user.name) {
			await updateName.mutateAsync(name)

			// The server reads the name and the email, also those in the menu of the app.
			router.refresh()
		}

		if (email === user.email) return onDone()

		await sendCode(email)

		setStep('code')

		// The step back shows what the user typed.
		setValues({ ...next, email })
	}

	async function confirm({ code }: CodeValues) {
		await confirmChange.mutateAsync(code.replace(/\s/g, ''))

		router.refresh()

		onDone()
	}

	if (step === 'code' && sentTo) {
		return (
			<DialogForm<CodeValues>
				key="code"
				title="Check your email"
				description={
					<>
						Enter the 6-digit code we sent to <span className="wrap-anywhere">{sentTo}</span>.
					</>
				}
				defaultValues={{ code: '' }}
				save={confirm}
				refusedField="code"
				submitLabel="Change email"
				back={
					<Button type="button" variant="plain" onClick={() => setStep('details')}>
						Back
					</Button>
				}
			>
				{notice && <Alert severity="warning" title={notice} />}

				<Field name="code" required>
					<Label>Verification code</Label>
					<CodeInput autoFocus />
				</Field>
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
			refusedField={{ email_unchanged: 'email' }}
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
