'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { latestError } from 'shared/providers'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from 'ui/card'
import { Code } from 'ui/code'
import { useConfirm } from 'ui/confirm'
import { CopyButton } from 'ui/copy-button'
import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form } from 'ui/modules/form'
import { Columns } from 'ui/structure/columns'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type { Factors, TotpSetup } from './account-api'
import {
	useConfirmTotp,
	useGenerateRecoveryCodes,
	useRemoveTotp,
	useSetEmailCodes,
	useStartTotpSetup,
} from './account-queries'
import { Section } from './section'

/**
 * The code of the QR code and its encoder. Only a user who sets up an
 * authenticator app sees a QR code, so the page does not wait for it.
 */
const loadQrCode = () => import('./qr-code')

/**
 * The QR code. Its `loading` placeholder gives the code a Suspense boundary of
 * its own and keeps the space of the code, so the section does not move when
 * the code shows.
 */
const QrCode = dynamic(() => loadQrCode().then((module) => module.QrCode), {
	loading: () => <div className="size-48 self-center" />,
})

type TwoStepProps = {
	factors: Factors
	/** Whether the user is an admin, whose emailed codes are always on. */
	admin: boolean
	/** The passkeys section, which shows under the status and before the app. */
	children: ReactNode
}

type CodeValues = { code: string }

/**
 * Card of the two-step sign-in of the signed-in user: the switch of
 * the emailed codes, the passkeys, the authenticator app, and the recovery codes.
 *
 * @remarks
 * The account page passes its passkeys section as `children`. An authenticator app
 * stays off until the user types a code from it, so a failed scan never turns
 * on a factor that the user cannot use. Recovery codes show only once, when the
 * gateway makes them (see {@link RecoveryCodes}). The card says what to turn on
 * only while two-step sign-in is off.
 */
export function TwoStep({ factors, admin, children }: TwoStepProps) {
	const start = useStartTotpSetup()
	const confirmTotp = useConfirmTotp()
	const removeApp = useRemoveTotp()
	const makeCodes = useGenerateRecoveryCodes()
	const setCodes = useSetEmailCodes()
	const [setup, setSetup] = useState<TotpSetup | null>(null)
	const confirm = useConfirm()

	const error = latestError(start, confirmTotp, removeApp, makeCodes, setCodes)

	const handleConfirm: FormSubmitHandler<CodeValues> = async ({ code }) => {
		await confirmTotp.mutateAsync(code.replace(/\s/g, ''))

		setSetup(null)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle level={2} size="xl">
					Two-step sign-in
				</CardTitle>
				{!factors.enabled && (
					<CardDescription>
						Turn on email codes, or add a passkey or an authenticator app.
					</CardDescription>
				)}
			</CardHeader>

			<Stack gap="lg">
				{error && <Alert severity="error" title={error.message} />}

				{!admin && (
					<>
						<Section
							title="Email codes"
							description={
								factors.email
									? 'Each time you sign in with a password, GitHub or Google, we email you a code.'
									: 'Get a code by email each time you sign in with a password, GitHub or Google.'
							}
							action={
								factors.email ? (
									<Button
										variant="solid"
										color="red"
										disabled={setCodes.isPending}
										onClick={async () => {
											const confirmed = await confirm({
												title: 'Turn off email codes?',
												description: 'You then sign in without a code.',
												confirm: { label: 'Turn off', color: 'red' },
											})

											if (confirmed) setCodes.mutate(false)
										}}
									>
										Turn off
									</Button>
								) : (
									<Button
										variant="solid"
										color="blue"
										disabled={setCodes.isPending}
										onClick={() => setCodes.mutate(true)}
									>
										Turn on
									</Button>
								)
							}
						/>

						<Divider soft />
					</>
				)}

				{children}

				<Divider soft />

				{factors.totp ? (
					<Section
						title="Authenticator app"
						description="Your authenticator app is on."
						action={
							<Button
								variant="solid"
								color="red"
								disabled={removeApp.isPending}
								onClick={async () => {
									const confirmed = await confirm({
										title: 'Remove the authenticator app?',
										description: 'Its codes stop working when you remove it.',
										confirm: { label: 'Remove', color: 'red' },
									})

									if (confirmed) removeApp.mutate()
								}}
							>
								Remove
							</Button>
						}
					/>
				) : setup ? (
					<Section
						title="Authenticator app"
						description="Scan this code with your authenticator app, or type the key into it. Then type the code that the app shows."
					>
						<QrCode
							value={setup.uri}
							label="QR code for your authenticator app"
							className="size-48 self-center"
						/>
						<Flex align="center" gap="sm">
							<Code className="break-all">{setup.secret}</Code>
							<CopyButton text={setup.secret} aria-label="Copy the key" />
						</Flex>
						<Form<CodeValues>
							defaultValues={{ code: '' }}
							validate={{
								code: (value) =>
									/^\d{6}$/.test(value.replace(/\s/g, ''))
										? undefined
										: 'Type the six digits that the app shows',
							}}
							onSubmit={handleConfirm}
						>
							<Stack gap="lg">
								<Field>
									<Label>Code from the app</Label>
									<Input name="code" inputMode="numeric" autoComplete="one-time-code" />
									<Message name="code" />
								</Field>
								<Flex gap="sm" wrap>
									<Button type="submit" color="blue" disabled={confirmTotp.isPending}>
										Turn on
									</Button>
									<Button type="button" variant="plain" onClick={() => setSetup(null)}>
										Cancel
									</Button>
								</Flex>
							</Stack>
						</Form>
					</Section>
				) : (
					<Section
						title="Authenticator app"
						description="Use the codes of an app such as 1Password or Google Authenticator."
						action={
							<Button
								variant="solid"
								color="blue"
								disabled={start.isPending}
								onClick={() => {
									// Fetch the code of the QR code while the gateway makes the secret.
									void loadQrCode()

									start.mutate(undefined, { onSuccess: setSetup })
								}}
							>
								Add
							</Button>
						}
					/>
				)}

				{factors.enabled && (
					<>
						<Divider soft />

						<RecoveryCodes
							count={factors.recovery_codes}
							pending={makeCodes.isPending}
							onMake={(show) => makeCodes.mutate(undefined, { onSuccess: show })}
						/>
					</>
				)}
			</Stack>
		</Card>
	)
}

type RecoveryCodesProps = {
	/** The number of unused recovery codes that the user has. */
	count: number
	/** Whether a request to make new codes is in progress. */
	pending: boolean
	/** Makes a new set of codes, and gives them to `show`. */
	onMake: (show: (codes: string[]) => void) => void
}

/**
 * The recovery codes section of {@link TwoStep}: the new codes once the gateway
 * makes them, or else the count of unused codes and the button that makes them.
 *
 * @internal
 * @remarks
 * The new codes stay until the user leaves the page or removes the last second
 * factor. The section holds them, so they go away when it closes.
 */
function RecoveryCodes({ count, pending, onMake }: RecoveryCodesProps) {
	const [codes, setCodes] = useState<string[] | null>(null)
	const confirm = useConfirm()

	// Next keeps a page that the user left, with its state, in a hidden `Activity`.
	// Only the cleanup of an effect runs then, so it removes the codes.
	useEffect(() => () => setCodes(null), [])

	if (codes) {
		return (
			<Section
				title="Recovery codes"
				description="Keep these codes in a safe place. Each code works once, in place of your second step. They do not show again."
				action={<CopyButton text={codes.join('\n')} aria-label="Copy the recovery codes" />}
			>
				{/* The list is `contents`, so each code is a cell of the grid. */}
				<Columns columns={2} gap="sm" className="font-mono">
					<ul className="contents">
						{codes.map((code) => (
							<li key={code}>{code}</li>
						))}
					</ul>
				</Columns>
			</Section>
		)
	}

	return (
		<Section
			title="Recovery codes"
			description={
				count === 0
					? 'You have no recovery codes. Create some, so that you can sign in if your second step does not work.'
					: `You have ${count} unused recovery ${count === 1 ? 'code' : 'codes'}.`
			}
			action={
				<Button
					variant="solid"
					disabled={pending}
					onClick={async () => {
						// New codes replace the old ones. With no old code, there is nothing to lose.
						const confirmed =
							count === 0 ||
							(await confirm({
								title: 'Create new recovery codes?',
								description: 'Your old recovery codes stop working.',
								confirm: { label: 'Create new codes' },
							}))

						if (confirmed) onMake(setCodes)
					}}
				>
					{count === 0 ? 'Create codes' : 'Create new codes'}
				</Button>
			}
		/>
	)
}
