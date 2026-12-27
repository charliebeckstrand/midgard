import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser'
import { sendSignal, startRegistration } from '@simplewebauthn/browser'
import type { Schema, SignInProvider } from 'auth'
import { downloadBlob } from 'ui/core'
import { bifrost, unwrap } from '../auth'

/**
 * The requests that the account page sends from the client. Each goes to a
 * same-origin `/auth/*` path, which the gateway serves (CONVENTIONS §6.3).
 */

/** A passkey of the signed-in user, as the gateway lists it. */
export type Passkey = Schema<'Passkey'>

/** The passkeys of the signed-in user. */
export async function fetchPasskeys(signal?: AbortSignal): Promise<Passkey[]> {
	const { data } = await unwrap(bifrost.GET('/auth/passkeys', { signal }))

	return data
}

/**
 * Adds a passkey to the signed-in user, and returns the new passkey.
 *
 * The gateway gives the options of the ceremony, the browser makes the passkey,
 * and the gateway checks the result. The gateway accepts a change only within
 * ten minutes of the sign-in, or of a confirmation that it is still the user.
 *
 * The errors of the ceremony are technical. The function throws one message for
 * the reader in their place, as the passkey sign-in does.
 */
export async function addPasskey(): Promise<Passkey> {
	const options = await unwrap(bifrost.POST('/auth/passkeys/options'))

	// The gateway passes the options of the browser API through, so its spec names no fields.
	const optionsJSON = options as PublicKeyCredentialCreationOptionsJSON

	const credential = await startRegistration({ optionsJSON }).catch((cause: unknown) => {
		throw new Error('Adding the passkey did not complete. Try again.', { cause })
	})

	return unwrap(bifrost.POST('/auth/passkeys', { body: credential }))
}

/**
 * Removes one passkey of the signed-in user, and tells the browser, so that the
 * password manager can hide or delete its copy.
 *
 * The passkey is gone from the gateway at that point. Thus a browser that does
 * not support the signal, or that refuses it, does not fail the removal.
 *
 * @fallback webauthn-signals until floor
 */
export async function removePasskey(id: string): Promise<void> {
	const { rp_id: rpID } = await unwrap(
		bifrost.DELETE('/auth/passkeys/{id}', { params: { path: { id } } }),
	)

	sendSignal({ signalName: 'unknownCredential', rpID, credentialID: id }).catch(() => {})
}

/** Names one passkey of the signed-in user, and returns the passkey. */
export async function renamePasskey({ id, name }: { id: string; name: string }): Promise<Passkey> {
	return unwrap(bifrost.PATCH('/auth/passkeys/{id}', { params: { path: { id } }, body: { name } }))
}

/** Changes the name of the signed-in user. `null` removes it. */
export async function updateName(name: string | null): Promise<void> {
	await unwrap(bifrost.PATCH('/auth/account', { body: { name } }))
}

/**
 * Starts the change of the email of the signed-in user. The gateway sends a code
 * to the new email.
 */
export async function startEmailChange(email: string): Promise<void> {
	await unwrap(bifrost.POST('/auth/account/email', { body: { email } }))
}

/** Changes the email with the code of {@link startEmailChange}. */
export async function confirmEmailChange(code: string): Promise<void> {
	await unwrap(bifrost.POST('/auth/account/email/confirm', { body: { code } }))
}

/** Changes the password of the signed-in user, or sets the first one. */
export async function setPassword(change: Schema<'PasswordChange'>): Promise<void> {
	await unwrap(bifrost.PUT('/auth/account/password', { body: change }))
}

/** Removes the password of the signed-in user, who must have a passkey. */
export async function removePassword(): Promise<void> {
	await unwrap(bifrost.DELETE('/auth/account/password'))
}

/** The second factors of the signed-in user, as the gateway reports them. */
export type Factors = Schema<'Factors'>

/** A new authenticator-app secret, before the user confirms it. */
export type TotpSetup = Schema<'TotpSetup'>

/** The second factors of the signed-in user. */
export async function fetchFactors(signal?: AbortSignal): Promise<Factors> {
	return unwrap(bifrost.GET('/auth/mfa', { signal }))
}

/**
 * Starts adding an authenticator app. The app stays off until
 * {@link confirmTotp} sends a code from it.
 */
export async function startTotpSetup(): Promise<TotpSetup> {
	return unwrap(bifrost.POST('/auth/mfa/totp/setup'))
}

/** Turns on the authenticator app with a code that it shows now. */
export async function confirmTotp(code: string): Promise<void> {
	await unwrap(bifrost.POST('/auth/mfa/totp', { body: { code } }))
}

/** Removes the authenticator app. */
export async function removeTotp(): Promise<void> {
	await unwrap(bifrost.DELETE('/auth/mfa/totp'))
}

/**
 * Turns the emailed codes of the signed-in user on or off. With them on, each
 * sign-in with a password, GitHub, or Google waits for a second step.
 */
export async function setEmailCodes(on: boolean): Promise<void> {
	await unwrap(on ? bifrost.PUT('/auth/mfa/email') : bifrost.DELETE('/auth/mfa/email'))
}

/** Replaces the recovery codes, and returns the new ones. The gateway shows them only this once. */
export async function generateRecoveryCodes(): Promise<string[]> {
	const { codes } = await unwrap(bifrost.POST('/auth/mfa/recovery-codes'))

	return codes
}

/** A GitHub or Google account connected to the signed-in user. */
export type Identity = Schema<'Identity'>

/** The GitHub and Google accounts connected to the signed-in user. */
export async function fetchIdentities(signal?: AbortSignal): Promise<Identity[]> {
	const { identities } = await unwrap(bifrost.GET('/auth/oauth/identities', { signal }))

	return identities
}

/**
 * Disconnects the account of the provider.
 *
 * The gateway refuses with a `409` when the user then has no way to sign in: no
 * password, no other connected account, and no passkey.
 */
export async function unlinkIdentity(provider: SignInProvider): Promise<void> {
	await unwrap(
		bifrost.DELETE('/auth/oauth/identities/{provider}', { params: { path: { provider } } }),
	)
}

/** Ends every session of the signed-in user but this one. */
export async function signOutElsewhere(): Promise<void> {
	await unwrap(bifrost.DELETE('/auth/sessions'))
}

/**
 * Downloads everything that the gateway keeps about the signed-in user, as a
 * JSON file.
 */
export async function downloadAccount(): Promise<void> {
	const account = await unwrap(bifrost.GET('/auth/account/export'))

	downloadBlob(
		new Blob([JSON.stringify(account, null, 2)], { type: 'application/json' }),
		`account-${account.exported_at.slice(0, 10)}.json`,
	)
}

/**
 * Deletes the account of the signed-in user and all of its data, and loads
 * `/login`.
 *
 * @remarks
 * The gateway accepts it only soon after the sign-in or a confirmation, and after
 * the second step. It refuses an admin with a `403`. Then the function loads
 * `/login` as a full page, as a sign-out does, so that no data of the user stays
 * in a query cache.
 */
export async function deleteAccount(): Promise<void> {
	await unwrap(bifrost.DELETE('/auth/account'))

	window.location.replace('/login')
}
