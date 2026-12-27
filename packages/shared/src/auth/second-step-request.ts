import type { Paths, Schema } from 'auth'
import createClient from 'openapi-fetch'

/** A way to give the second step, as the gateway names it. */
export type SecondFactorMethod = 'email' | 'passkey' | 'totp' | 'recovery_code'

/** The second factors of a user, as the gateway's `GET /auth/mfa` reports them. */
export type SecondFactors = Schema<'Factors'>

/**
 * Returns the methods that can give the second step, in the order of the
 * gateway. Recovery codes count only next to another method.
 */
export function secondFactorMethods({
	email,
	passkeys,
	totp,
	recovery_codes,
}: SecondFactors): SecondFactorMethod[] {
	const methods: SecondFactorMethod[] = []

	if (email) methods.push('email')

	if (passkeys > 0) methods.push('passkey')

	if (totp) methods.push('totp')

	if (methods.length > 0 && recovery_codes > 0) methods.push('recovery_code')

	return methods
}

/** What the dialog asks for, before the gateway accepts a change. */
export type SecondStepRequest =
	| {
			kind: 'second-step'
			/** The methods that the user has. */
			methods: SecondFactorMethod[]
	  }
	| {
			kind: 'sign-in'
			/** The email of the user, for the link that sets a password. */
			email: string
			/** Whether the user can confirm with a password. */
			password: boolean
			/** Whether the user can confirm with a passkey. */
			passkey: boolean
	  }

type OpenDialog = (request: SecondStepRequest) => Promise<boolean>

// Opens the dialog of the mounted `SecondStepDialog`, and resolves to `true`
// when the user gives what it asks for.
let openDialog: OpenDialog | undefined

/**
 * Sets the function that opens the dialog, or clears it.
 *
 * @internal
 */
export function setSecondStepDialog(open: OpenDialog | undefined): void {
	openDialog = open
}

/**
 * Whether a mounted `SecondStepDialog` can ask for the second step on the page.
 *
 * @internal
 */
export function hasSecondStepDialog(): boolean {
	return openDialog !== undefined
}

/**
 * Makes a check that runs one time for all the calls at the same time. A failed
 * check, such as a lost connection or a dialog chunk that did not load, resolves
 * to `false`. Thus {@link fetchWithSecondStep} returns the first response.
 */
function shared(check: () => Promise<boolean>): () => Promise<boolean> {
	let pending: Promise<boolean> | undefined

	return () => {
		pending ??= check()
			.catch(() => false)
			.finally(() => {
				pending = undefined
			})

		return pending
	}
}

// The checks do not use `fetchWithSecondStep`, because that function waits on them.
// The client reads the global `fetch` at each call.
const gateway = createClient<Paths>({ fetch: (request) => fetch(request) })

/**
 * Makes sure that the current session passed the second step, and resolves to
 * `true` when it did. When the session did not, and the user has a second
 * factor, it opens the `SecondStepDialog`.
 *
 * @remarks
 * Use it before a full page load that needs the second step, such as the
 * connect of a GitHub account. For a request, use {@link fetchWithSecondStep}.
 * It resolves to `false` when the user closes the dialog, when the page goes away
 * or asks for another proof first, when no dialog is mounted, or when the check
 * fails.
 */
export const ensureSecondStep: () => Promise<boolean> = shared(async () => {
	const { data: session } = await gateway.GET('/auth/session')

	if (!session) return false

	if (session.two_step) return true

	const { data: factors } = await gateway.GET('/auth/mfa')

	if (!factors) return false

	const methods = secondFactorMethods(factors)

	// The gateway asks a user without a second factor for no second step.
	if (methods.length === 0) return true

	return openDialog ? openDialog({ kind: 'second-step', methods }) : false
})

/** Asks the user to confirm with the password or a passkey that it is still them. */
const confirmSignIn = shared(async () => {
	const [{ data: account }, { data: factors }] = await Promise.all([
		gateway.GET('/auth/account'),
		gateway.GET('/auth/mfa'),
	])

	if (!openDialog || !account || !factors) return false

	return openDialog({
		kind: 'sign-in',
		email: account.user.email,
		password: account.has_password,
		passkey: factors.passkeys > 0,
	})
})

/**
 * How old a sign-in or a confirmation can be for {@link ensureRecentSignIn}. The
 * gateway accepts ten minutes. The minute less is for the page load that follows.
 */
const RECENT_SIGN_IN_MS = 9 * 60 * 1000

/**
 * Makes sure that the user signed in, or confirmed that it is them, in the last
 * minutes, and resolves to `true` when they did. When they did not, it opens the
 * `SecondStepDialog`, which asks for the password or a passkey.
 *
 * @remarks
 * Use it as {@link ensureSecondStep}, and after it, before a full page load that
 * changes how the user signs in. It compares the times of the gateway with the
 * `Date` of the answer, because the clock of the device can be wrong.
 */
export async function ensureRecentSignIn(): Promise<boolean> {
	const { data: session, response } = await gateway.GET('/auth/session').catch(() => ({
		data: undefined,
		response: undefined,
	}))

	if (!session) return false

	const now = new Date(response.headers.get('date') ?? Date.now()).getTime()

	const provenAt = new Date(session.confirmed_at ?? session.created_at).getTime()

	return now - provenAt < RECENT_SIGN_IN_MS || confirmSignIn()
}

/** What to ask the user for, by the code that the gateway refuses with. */
const checks: Record<string, () => Promise<boolean>> = {
	second_step_required: ensureSecondStep,
	sign_in_again: confirmSignIn,
}

/**
 * Sends a same-origin request. When the gateway answers `403` with the code
 * `second_step_required`, it calls {@link ensureSecondStep}. With the code
 * `sign_in_again`, it asks the user to confirm that it is still them. After the
 * answer of the user, it sends the request again. One request can need both, and
 * the function asks for each at most one time.
 *
 * @remarks
 * The `fetch` of the `bifrost` client. When the user does not give the proof,
 * the refusal comes back.
 */
export async function fetchWithSecondStep(request: Request): Promise<Response> {
	const asked = new Set<string>()

	while (true) {
		const response = await fetch(request.clone())

		if (response.status !== 403) return response

		const body = (await response
			.clone()
			.json()
			.catch(() => null)) as { code?: string } | null

		const code = body?.code ?? ''

		const check = checks[code]

		if (!check || asked.has(code) || !(await check())) return response

		asked.add(code)
	}
}
