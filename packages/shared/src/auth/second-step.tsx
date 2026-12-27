'use client'

import type { Schema } from 'auth'
import type { ReactNode } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Field, Fieldset, Label } from 'ui/fieldset'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormSubmit } from 'ui/modules/form'
import type { MessageDescriptor } from 'ui/primitives/intl'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { authMessages } from './auth-messages'
import { bifrost } from './bifrost'
import { CodeInput } from './code-input'
import { ConfirmSignIn } from './confirm-sign-in'
import { askForPasskey, passkeyErrorMessage } from './passkey-proof'
import { expireSession } from './return-path'
import type { SecondFactorMethod, SecondStepRequest } from './second-step-request'
import { useLeaving } from './use-leaving'
import { useServerError } from './use-server-error'

/** The proof that `/auth/session/verify` accepts. */
type SecondFactorProof = Schema<'SecondFactorRequest'>

type SecondStepProps = {
	/** The methods that the user has. */
	methods: SecondFactorMethod[]
	/** Runs after the gateway accepts the proof. */
	onVerified: () => void
	/** Runs when the user does not give the second step. */
	onCancel: () => void
	/** The label of the cancel button. */
	cancelLabel: string
	/**
	 * Focus the code field, or the passkey button when no field shows. Turn it on
	 * when the form takes the place of a control that had the focus.
	 * @defaultValue false
	 */
	autoFocus?: boolean
	/** Renders the form under its title, which changes with the method that shows. */
	render: (title: string, form: ReactNode) => ReactNode
}

type CodeValues = { code: string }

/** Attributes of the code field for a recovery code. */
const recoveryInput = {
	autoSubmit: false,
	inputMode: undefined,
	autoComplete: 'off',
	autoCapitalize: 'none',
	spellCheck: false,
} as const

/** A method that the user gives as a typed code. */
type CodeMethod = Exclude<SecondFactorMethod, 'passkey'>

/** What the form shows for each method, and the proof that it sends. */
const codeMethods: Record<
	CodeMethod,
	{
		label: MessageDescriptor
		/** The label of the button that switches to the method. */
		use: MessageDescriptor
		/** Attributes of the code field, for a code that is not six digits. */
		input?: typeof recoveryInput
		proof: (code: string) => SecondFactorProof
	}
> = {
	email: {
		label: authMessages.emailCode,
		use: authMessages.useEmail,
		proof: (code) => ({ email_code: code.replace(/\s/g, '') }),
	},
	totp: {
		label: authMessages.authenticatorCode,
		use: authMessages.useAuthenticator,
		proof: (code) => ({ totp: code.replace(/\s/g, '') }),
	},
	recovery_code: {
		label: authMessages.recoveryCode,
		use: authMessages.useRecoveryCode,
		input: recoveryInput,
		proof: (code) => ({ recovery_code: code.trim() }),
	},
}

/**
 * The places of the buttons that switch to another code. A button keeps its
 * place when its label changes, so it keeps the focus.
 */
const switches = ['first', 'second'] as const

/**
 * Form of the second step: an emailed code, a code from an authenticator app, a
 * recovery code, or a passkey. It sends the proof to `/auth/session/verify`,
 * which marks the current session as past the second step.
 *
 * @internal
 * @remarks
 * The form shows the emailed code first when the user has it, and else the
 * authenticator app. The user picks each other code with a link. A user that
 * has only a passkey and recovery codes sees no field before that pick.
 *
 * When the emailed code shows first, the form asks the gateway to send it as it
 * mounts. The gateway sends at most one code a minute. A form that mounts again
 * in that minute, such as after a reload, keeps the code that is in the inbox.
 * The text over the field is a live region, so it announces a new code. It is
 * empty after a send that fails, because the inbox can have no code that works.
 *
 * A pasted or autofilled emailed code or app code submits the form ({@link CodeInput}).
 * A refused code shows its error on the field. An alert over the form shows each
 * other error, such as a refused passkey or too many tries.
 *
 * A switch between the kinds of code clears the field and keeps the form on
 * the page. Thus a dismissal of the error alert can return the focus to the
 * control that sent the code. When the user has another kind of code to type, the
 * switch also stays, with the label of that kind, and keeps the focus.
 */
export function SecondStep({
	methods,
	onVerified,
	onCancel,
	cancelLabel,
	autoFocus = false,
	render,
}: SecondStepProps) {
	const codes = methods.filter((method) => method !== 'passkey')

	const hasPasskey = methods.includes('passkey')

	const intl = useIntl()

	const [method, setMethod] = useState<CodeMethod | undefined>(() =>
		codes[0] === 'recovery_code' && hasPasskey ? undefined : codes[0],
	)

	const [errorAlert, setServerError] = useServerError()

	// The last send of the emailed code. It starts as `sent`, because the form sends a code as it mounts.
	const [delivery, setDelivery] = useState<'sent' | 'resent' | 'failed'>('sent')

	const [sending, setSending] = useState(false)

	const [checking, setChecking] = useState(false)

	const [leaving, leave] = useLeaving()

	const shown = method && codeMethods[method]

	const others = codes.filter((each) => each !== method)

	const codeForm = useRef<HTMLFormElement>(null)

	// The form and its field stay mounted, so that the return target of the error
	// alert stays on the page. A native reset clears the field and the errors.
	function switchCode(next: CodeMethod) {
		codeForm.current?.reset()

		setMethod(next)
	}

	async function submit(proof: SecondFactorProof) {
		try {
			const { response, error } = await bifrost.POST('/auth/session/verify', { body: proof })

			// The form stays disabled until the next page or the closed dialog replaces it.
			if (response.ok) return leave(onVerified)

			// The gateway ends the session after too many wrong tries. A full page load
			// opens the expired sign-in, so that no state of the second step stays.
			if (response.status === 410) return leave(expireSession)

			const codeRejected = intl.formatMessage(authMessages.codeRejected)

			// A `400` refuses the proof. The message of the gateway names a code and a
			// passkey, so the field of a typed code shows words about the code only.
			if (response.status === 400 && !('passkey' in proof)) {
				setServerError('')

				return { fieldErrors: { code: codeRejected } }
			}

			setServerError(error?.message || codeRejected)
		} catch {
			setServerError(intl.formatMessage(authMessages.unexpected))
		}

		// The alert shows the error, so the form holds no issue. The refused code
		// must not become the value that a switch of the code resets to.
		return { saved: false } as const
	}

	const handleSubmit: FormSubmitHandler<CodeValues> = async ({ code }) => {
		return shown && submit(shown.proof(code))
	}

	// The gateway refuses a second code in the same minute. The first code still
	// works then, so the text stays, and only a press of the button shows the error.
	async function sendCode(next: 'sent' | 'resent') {
		try {
			const { response, error } = await bifrost.POST('/auth/session/verify/email')

			if (response.ok) return setDelivery(next)

			const recent = error?.code === 'email_recently_sent'

			if (recent && next === 'sent') return

			if (!recent) setDelivery('failed')

			setServerError(error?.message || intl.formatMessage(authMessages.codeNotSent))
		} catch {
			setDelivery('failed')

			setServerError(intl.formatMessage(authMessages.codeNotSent))
		}
	}

	async function resend() {
		// A change of the text announces the new code, also after an earlier new code.
		if (delivery === 'resent') setDelivery('sent')

		setServerError('')

		setSending(true)

		await sendCode('resent')

		setSending(false)
	}

	// A second passkey check aborts the first one, whose error would then show.
	async function checkPasskey() {
		setChecking(true)

		try {
			await submit(await askForPasskey())
		} catch (error) {
			setServerError(passkeyErrorMessage(intl, error))
		}

		setChecking(false)
	}

	// The ref keeps the send to one time, also when Strict Mode runs the effect two times.
	const started = useRef(false)

	const sendOnMount = useEffectEvent(() => {
		if (method !== 'email' || started.current) return

		started.current = true

		void sendCode('sent')
	})

	useEffect(() => sendOnMount(), [])

	return render(
		intl.formatMessage(method === 'email' ? authMessages.checkEmail : authMessages.confirmIdentity),
		<Fieldset disabled={leaving}>
			<Stack gap="xl">
				{errorAlert}

				{method === 'email' && (
					<Text role="status" className={delivery === 'failed' ? 'sr-only' : 'text-center'}>
						{delivery !== 'failed' &&
							intl.formatMessage(
								delivery === 'resent' ? authMessages.newCodeSent : authMessages.codeSent,
							)}
					</Text>
				)}

				{shown && (
					<Form<CodeValues> ref={codeForm} defaultValues={{ code: '' }} onSubmit={handleSubmit}>
						<Stack gap="xl">
							<Field name="code" required>
								<Label>{intl.formatMessage(shown.label)}</Label>
								<CodeInput autoFocus={autoFocus} {...shown.input} />
							</Field>

							<FormSubmit className="w-full">
								{intl.formatMessage(authMessages.continue)}
							</FormSubmit>
						</Stack>
					</Form>
				)}

				{hasPasskey && (
					<Button
						type="button"
						variant={shown ? 'outline' : undefined}
						className="w-full"
						autoFocus={autoFocus && !shown}
						// A loading button stays enabled, so it keeps the focus.
						loading={checking}
						onClick={checkPasskey}
					>
						{intl.formatMessage(authMessages.usePasskey)}
					</Button>
				)}

				{(method === 'email' || others.length > 0) && (
					<Flex justify="center" gap="sm" wrap>
						{method === 'email' && (
							<Button
								type="button"
								variant="bare"
								size="xs"
								color="blue"
								loading={sending}
								onClick={resend}
							>
								{intl.formatMessage(authMessages.sendNewCode)}
							</Button>
						)}

						{switches.map((place, index) => {
							const other = others[index]

							return (
								other && (
									<Button
										key={place}
										type="button"
										variant="bare"
										size="xs"
										color="blue"
										onClick={() => switchCode(other)}
									>
										{intl.formatMessage(codeMethods[other].use)}
									</Button>
								)
							)
						})}
					</Flex>
				)}

				<Button type="button" variant="plain" className="self-center" onClick={onCancel}>
					{cancelLabel}
				</Button>
			</Stack>
		</Fieldset>,
	)
}

/** A request for a proof, from the checks of `second-step-request`. */
export type SecondStepPending = {
	request: SecondStepRequest
	resolve: (verified: boolean) => void
}

/**
 * Dialog of the second step, or of the confirmation that it is still the user.
 * The `SecondStepDialog` host loads this module when the gateway first asks for
 * one, and then renders it.
 *
 * @internal
 * @remarks
 * The dialog is open while `pending` is set. After the fifth wrong try, the
 * gateway ends the session, and the page goes to `/login?expired=true`.
 */
export function SecondStepPanel({ pending }: { pending: SecondStepPending | undefined }) {
	const intl = useIntl()

	const request = pending?.request

	const answers = {
		onVerified: () => pending?.resolve(true),
		onCancel: () => pending?.resolve(false),
		render: (title: string, form: ReactNode) => (
			<>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
				</DialogHeader>

				<DialogBody>{form}</DialogBody>
			</>
		),
	}

	return (
		<Dialog open={pending !== undefined} onOpenChange={(open) => open || pending?.resolve(false)}>
			<DialogPanel
				// The Cancel button of the form closes the dialog, so it has no Close row.
				footer={false}
			>
				{request?.kind === 'second-step' && (
					<SecondStep
						methods={request.methods}
						cancelLabel={intl.formatMessage(authMessages.cancel)}
						{...answers}
					/>
				)}

				{request?.kind === 'sign-in' && <ConfirmSignIn {...request} {...answers} />}
			</DialogPanel>
		</Dialog>
	)
}
