'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SignInProvider } from 'auth'
import { sendVerificationEmail } from '../auth'
import type { Seed } from '../queries'
import { seededQuery } from '../queries'
import type { Factors, Identity, Passkey } from './account-api'
import {
	addPasskey,
	confirmEmailChange,
	confirmTotp,
	deleteAccount,
	downloadAccount,
	fetchFactors,
	fetchIdentities,
	fetchPasskeys,
	generateRecoveryCodes,
	removePasskey,
	removePassword,
	removeTotp,
	renamePasskey,
	setEmailCodes,
	setPassword,
	signOutElsewhere,
	startEmailChange,
	startTotpSetup,
	unlinkIdentity,
	updateName,
} from './account-api'

// Each mutation sets `inlineError`, because the page shows its error in place.

/**
 * The query keys, in one place. A reader and a writer name the same entry, and
 * an update that spelled a key a second way would change nothing.
 */
export const accountKeys = {
	passkeys: ['account', 'passkeys'] as const,
	factors: ['account', 'factors'] as const,
	identities: ['account', 'identities'] as const,
}

/**
 * The passkeys of the signed-in user. The server page reads the list first and
 * seeds the query with it (see `seededQuery`), so the first render has no fetch.
 */
export function usePasskeys(initial: Seed<Passkey[]>) {
	return useQuery({
		queryKey: accountKeys.passkeys,
		queryFn: ({ signal }) => fetchPasskeys(signal),
		...seededQuery(initial),
	})
}

/**
 * The second factors of the signed-in user. The server page seeds it, like
 * {@link usePasskeys}.
 */
export function useFactors(initial: Seed<Factors>) {
	return useQuery({
		queryKey: accountKeys.factors,
		queryFn: ({ signal }) => fetchFactors(signal),
		...seededQuery(initial),
	})
}

/** Adds a passkey, writes it into the cached list, and refetches the factors. */
export function useAddPasskey() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: addPasskey,
		onSuccess: (added) => {
			client.setQueryData<Passkey[]>(accountKeys.passkeys, (passkeys) => [
				...(passkeys ?? []),
				added,
			])

			client.invalidateQueries({ queryKey: accountKeys.factors })
		},
	})
}

/** Removes a passkey, removes it from the cached list, and refetches the factors. */
export function useRemovePasskey() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: removePasskey,
		onSuccess: (_, id) => {
			client.setQueryData<Passkey[]>(accountKeys.passkeys, (passkeys) =>
				passkeys?.filter((passkey) => passkey.id !== id),
			)

			client.invalidateQueries({ queryKey: accountKeys.factors })
		},
	})
}

/** Names a passkey, and writes it into the cached list. */
export function useRenamePasskey() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: renamePasskey,
		onSuccess: (renamed) => {
			client.setQueryData<Passkey[]>(accountKeys.passkeys, (passkeys) =>
				passkeys?.map((passkey) => (passkey.id === renamed.id ? renamed : passkey)),
			)
		},
	})
}

/** Changes the name of the signed-in user. */
export function useUpdateName() {
	return useMutation({ mutationFn: updateName, meta: { inlineError: true } })
}

/** Starts the change of the email of the signed-in user. */
export function useStartEmailChange() {
	return useMutation({ mutationFn: startEmailChange, meta: { inlineError: true } })
}

/** Changes the email with the code that the gateway sent. */
export function useConfirmEmailChange() {
	return useMutation({ mutationFn: confirmEmailChange, meta: { inlineError: true } })
}

/** Changes the password of the signed-in user, or sets the first one. */
export function useSetPassword() {
	return useMutation({ mutationFn: setPassword, meta: { inlineError: true } })
}

/** Removes the password of the signed-in user. */
export function useRemovePassword() {
	return useMutation({ mutationFn: removePassword, meta: { inlineError: true } })
}

/** Emails the signed-in user a new link that verifies the email. */
export function useSendVerificationEmail() {
	return useMutation({ mutationFn: sendVerificationEmail, meta: { inlineError: true } })
}

/** Starts adding an authenticator app. The caller keeps the secret it returns. */
export function useStartTotpSetup() {
	return useMutation({ mutationFn: startTotpSetup, meta: { inlineError: true } })
}

/** Turns on the authenticator app, and refetches the factors. */
export function useConfirmTotp() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: confirmTotp,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.factors }),
	})
}

/** Removes the authenticator app, and refetches the factors. */
export function useRemoveTotp() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: removeTotp,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.factors }),
	})
}

/** Turns the emailed codes on or off, and refetches the factors. */
export function useSetEmailCodes() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: setEmailCodes,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.factors }),
	})
}

/** Makes new recovery codes, and refetches the factors. The caller shows the codes. */
export function useGenerateRecoveryCodes() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: generateRecoveryCodes,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.factors }),
	})
}

/**
 * The GitHub and Google accounts of the signed-in user. The server page seeds
 * it, like {@link usePasskeys}.
 */
export function useIdentities(initial: Seed<Identity[]>) {
	return useQuery({
		queryKey: accountKeys.identities,
		queryFn: ({ signal }) => fetchIdentities(signal),
		...seededQuery(initial),
	})
}

/** Disconnects an account, and removes it from the cached list. */
export function useUnlinkIdentity() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: unlinkIdentity,
		onSuccess: (_, provider: SignInProvider) => {
			client.setQueryData<Identity[]>(accountKeys.identities, (identities) =>
				identities?.filter((identity) => identity.provider !== provider),
			)
		},
	})
}

/** Ends every session of the signed-in user but this one. */
export function useSignOutElsewhere() {
	return useMutation({ mutationFn: signOutElsewhere, meta: { inlineError: true } })
}

/** Downloads the account of the signed-in user as a JSON file. */
export function useDownloadAccount() {
	return useMutation({ mutationFn: downloadAccount, meta: { inlineError: true } })
}

/** Deletes the account of the signed-in user, and loads `/login`. */
export function useDeleteAccount() {
	return useMutation({ mutationFn: deleteAccount, meta: { inlineError: true } })
}
