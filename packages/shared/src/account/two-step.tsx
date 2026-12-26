'use client'

import { Smartphone } from 'lucide-react'
import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Code } from 'ui/code'
import { useConfirm } from 'ui/confirm'
import { CopyButton, useCopyButtonState } from 'ui/copy-button'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { Input } from 'ui/input'
import { List, ListItem, ListLabel } from 'ui/list'
import type { FormSubmitHandler } from 'ui/modules/form'
import { Form, FormSubmit } from 'ui/modules/form'
import { Columns } from 'ui/structure/columns'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { latestError } from '../providers'
import type { Factors, TotpSetup } from './account-api'
import {
	useConfirmTotp,
	useGenerateRecoveryCodes,
	useRemoveTotp,
	useSetEmailCodes,
	useStartTotpSetup,
} from './account-queries'
import { RemoveButton } from './remove-button'
import { Section } from './section'
import { SectionCard } from './section-card'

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
	/** The passkeys section, which shows before the authenticator app. */
	children: ReactNode
}

type CodeValues = { code: string }

/**
 * Card of the two-factor authentication of the signed-in user: the switch of
 * the emailed codes, the passkeys, the authenticator app, and the recovery codes.
 *
 * @remarks
 * The account page passes its passkeys section as `children`. An authenticator app
 * stays off until the user types a code from it, so a failed scan never turns
 * on a factor that the user cannot use. Recovery codes show only once, when the
 * gateway makes them (see {@link RecoveryCodes}).
 */
export function TwoStep({ factors, admin, children }: TwoStepProps) {
	const start = useStartTotpSetup()
	const confirmTotp = useConfirmTotp()
	const removeApp = useRemoveTotp()
	const makeCodes = useGenerateRecoveryCodes()
	const setCodes = useSetEmailCodes()
	const [setup, setSetup] = useState<TotpSetup | null>(null)
	const confirm = useConfirm()

	const appError = latestError(start, removeApp)

	// The setup takes the place of the button that had the focus. When it closes,
	// the control that takes its place gets the focus.
	const setupTookFocus = start.isSuccess

	const handleConfirm: FormSubmitHandler<CodeValues> = async ({ code }) => {
		await confirmTotp.mutateAsync(code.replace(/\s/g, ''))

		setSetup(null)
	}

	return (
		<SectionCard title="Two-factor authentication">
			<Stack gap="lg">
				{!admin && (
					<>
						<Section
							title="Email codes"
							description={
								factors.email
									? 'Each time you sign in with a password, GitHub or Google, we email you a code.'
									: 'Get a code by email each time you sign in with a password, GitHub or Google.'
							}
							error={setCodes.error}
							action={
								factors.email ? (
									<Button
										variant="solid"
										aria-label="Disable email codes"
										disabled={setCodes.isPending}
										onClick={async () => {
											const confirmed = await confirm({
												title: 'Disable email codes?',
												description: 'You then sign in without a code.',
												confirm: { label: 'Disable' },
											})

											if (confirmed) setCodes.mutate(false)
										}}
									>
										Disable
									</Button>
								) : (
									<Button
										variant="solid"
										color="green"
										aria-label="Enable email codes"
										disabled={setCodes.isPending}
										onClick={() => setCodes.mutate(true)}
									>
										Enable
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
					<Section title="Authenticator app" error={appError}>
						<List
							items={[{ id: 'totp' }]}
							getKey={(item) => item.id}
							variant="outline"
							aria-label="Authenticator app"
						>
							{() => (
								<ListItem
									prefix={<Icon icon={<Smartphone />} />}
									suffix={
										<RemoveButton
											label="Remove the authenticator app"
											title="Remove the authenticator app?"
											description="Its codes stop working when you remove it."
											disabled={removeApp.isPending}
											autoFocus={setupTookFocus}
											onRemove={() => removeApp.mutate()}
										/>
									}
								>
									<ListLabel>Your authenticator app</ListLabel>
								</ListItem>
							)}
						</List>
					</Section>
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
							<CopyButton text={setup.secret} aria-label="Copy the key" autoFocus />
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
								{/* The form drops the error of a submit that ends while its tab is hidden, and the mutation keeps it. */}
								{confirmTotp.error && <Alert severity="error" title={confirmTotp.error.message} />}

								<Field name="code">
									<Label>Verification code</Label>
									<Input inputMode="numeric" autoComplete="one-time-code" />
								</Field>
								<Flex gap="sm" wrap>
									<FormSubmit color="green">Enable</FormSubmit>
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
						error={appError}
						action={
							<Button
								variant="solid"
								color="blue"
								aria-label="Add an authenticator app"
								disabled={start.isPending}
								autoFocus={setupTookFocus}
								onClick={() => {
									// Fetch the code of the QR code while the gateway makes the secret.
									void loadQrCode()

									// The error of the last setup is not about the new one.
									confirmTotp.reset()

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
							error={makeCodes.error}
							onMake={(show) => makeCodes.mutate(undefined, { onSuccess: show })}
						/>
					</>
				)}
			</Stack>
		</SectionCard>
	)
}

type RecoveryCodesProps = {
	/** The number of unused recovery codes that the user has. */
	count: number
	/** Whether a request to make new codes is in progress. */
	pending: boolean
	error: Error | null
	/** Makes a new set of codes, and gives them to `show`. */
	onMake: (show: (codes: string[]) => void) => void
}

/**
 * The recovery codes section of {@link TwoStep}: the new codes once the gateway
 * makes them, or else the count of unused codes and the button that makes them.
 *
 * @internal
 * @remarks
 * The new codes stay until the user leaves the tab or the page, or removes the last second
 * factor. The section holds them, so they go away when it closes.
 */
function RecoveryCodes({ count, pending, error, onMake }: RecoveryCodesProps) {
	const [codes, setCodes] = useState<string[] | null>(null)
	const confirm = useConfirm()

	// A page or a tab that the user left stays, with its state, in a hidden `Activity`.
	// Only the cleanup of an effect runs then, so it removes the codes.
	useEffect(() => () => setCodes(null), [])

	if (codes) {
		return (
			<Section
				title="Recovery codes"
				description="Keep these codes in a safe place. Each code works once, in place of your second factor. They do not show again."
				action={<CopyCodes codes={codes} />}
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
					? 'You have no recovery codes. Create some, so that you can sign in if your second factor does not work.'
					: `You have ${count} unused recovery ${count === 1 ? 'code' : 'codes'}.`
			}
			error={error}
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

/**
 * The button that copies the new recovery codes. For two seconds, its label is the result.
 *
 * @internal
 */
function CopyCodes({ codes }: { codes: string[] }) {
	const { copied, failed, copy } = useCopyButtonState({ text: codes.join('\n') })

	return (
		<Button
			variant="solid"
			color={copied ? 'green' : failed ? 'red' : undefined}
			onClick={() => void copy()}
		>
			{copied ? 'Copied' : failed ? 'Copy failed' : 'Copy codes'}
		</Button>
	)
}
