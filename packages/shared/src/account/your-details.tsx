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
import { RequestError } from '../auth'
import { email as emailRule } from '../auth/form-validators'
import { useConfirmEmailChange, useStartEmailChange, useUpdateName } from './account-queries'
import { DialogForm } from './dialog-form'
import { Section } from './section'
import { SectionCard } from './section-card'

type DetailsValues = { name: string; email: string }

/** The email change whose codes the gateway sent last. */
type SentCodes = { email: string } & Schema<'EmailChange'>

type EditDetailsProps = {
	user: User
	sent: SentCodes | undefined
	onSent: (sent: SentCodes) => void
	/** Runs after everything is saved. */
	onDone: () => void
}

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
 * that the gateway sends to it. When the current email is verified and the session
 * did not pass a second step, that email gets a code too, and the dialog asks for
 * both. The card keeps the change that waits, so a user who closed the dialog or
 * went back can still type a code that is in the inbox.
 */
export function YourDetails({ user }: { user: User }) {
	const [open, setOpen] = useState(false)
	const [sent, setSent] = useState<SentCodes>()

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
						<EditDetails user={user} sent={sent} onSent={setSent} onDone={() => setOpen(false)} />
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
function EditDetails({ user, sent, onSent, onDone }: EditDetailsProps) {
	const intl = useIntl()
	const router = useRouter()
	const updateName = useUpdateName()
	const startChange = useStartEmailChange()
	const confirmChange = useConfirmEmailChange()

	const [values, setValues] = useState<DetailsValues>({ name: user.name ?? '', email: user.email })
	const [step, setStep] = useState<'details' | 'codes'>('details')

	async function save(next: DetailsValues) {
		const name = next.name.trim() || null
		const email = next.email.trim()

		if (name !== user.name) {
			await updateName.mutateAsync(name)

			// The server reads the name and the email, also those in the menu of the app.
			router.refresh()
		}

		if (email === user.email) return onDone()

		try {
			onSent({ email, ...(await startChange.mutateAsync(email)) })
		} catch (error) {
			// The gateway sends one email a minute at most. The codes that it just sent still work.
			const recent = error instanceof RequestError && error.code === 'email_recently_sent'

			if (!recent || sent?.email !== email) throw error
		}

		setStep('codes')

		// The step back shows what the user typed.
		setValues({ ...next, email })
	}

	async function confirm({ code, currentCode }: CodeValues) {
		await confirmChange.mutateAsync({
			code: removeSpaces(code),
			current_code: sent?.current_code_required ? removeSpaces(currentCode) : undefined,
		})

		router.refresh()

		onDone()
	}

	if (step === 'codes' && sent) {
		return (
			<DialogForm<CodeValues>
				key="codes"
				title="Check your email"
				description={
					sent.current_code_required
						? 'We sent a code to your new email, and another one to your current email.'
						: 'We sent a code to your new email.'
				}
				defaultValues={{ code: '', currentCode: '' }}
				save={confirm}
				submitLabel="Change email"
				back={
					<Button type="button" variant="plain" onClick={() => setStep('details')}>
						Back
					</Button>
				}
			>
				<Field name="code" required>
					<Label className="wrap-anywhere">Code sent to {sent.email}</Label>
					<Input {...codeInput} autoFocus />
				</Field>

				{sent.current_code_required && (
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
