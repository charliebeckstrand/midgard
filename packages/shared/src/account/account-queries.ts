'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SignInProvider } from 'auth'
import { useRouter } from 'next/navigation'
import { RequestError, sendVerificationEmail } from '../auth'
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
	all: ['account'] as const,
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

/**
 * Returns a function that reads the account again after a change: the queries, and
 * the server page, which holds the recent activity.
 *
 * @internal
 * @remarks
 * A change can ask for a proof first, and the proof can use a recovery code or a
 * passkey. Thus each change reads all the queries, and not only its own. A
 * refresh of the page alone does not change them, because a seed fills only an
 * empty entry.
 *
 * It gives the promise of the queries. A mutation returns it to stay pending until
 * the page shows the new state. A mutation does not wait when it wrote its
 * result into the cache, or when its caller shows the result.
 */
function useReadAgain() {
	const client = useQueryClient()

	const router = useRouter()

	return () => {
		router.refresh()

		return client.invalidateQueries({ queryKey: accountKeys.all })
	}
}

/**
 * Whether the gateway refuses a change because the account changed in another
 * tab, so that the page shows an old state.
 */
function isOldState(error: Error, code: string): boolean {
	return error instanceof RequestError && error.code === code
}

/** Adds a passkey, writes it into the cached list, and reads the account again. */
export function useAddPasskey() {
	const client = useQueryClient()

	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: addPasskey,
		onSuccess: (added) => {
			client.setQueryData<Passkey[]>(accountKeys.passkeys, (passkeys) => [
				...(passkeys ?? []),
				added,
			])

			void readAgain()
		},
	})
}

/** Removes a passkey, removes it from the cached list, and reads the account again. */
export function useRemovePasskey() {
	const client = useQueryClient()

	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: removePasskey,
		onSuccess: (_, id) => {
			client.setQueryData<Passkey[]>(accountKeys.passkeys, (passkeys) =>
				passkeys?.filter((passkey) => passkey.id !== id),
			)

			void readAgain()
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

/** Starts the change of the email of the signed-in user, and reads the queries again. */
export function useStartEmailChange() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: startEmailChange,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.all }),
	})
}

/** Changes the email with the code that the gateway sent. */
export function useConfirmEmailChange() {
	return useMutation({ mutationFn: confirmEmailChange, meta: { inlineError: true } })
}

/**
 * Changes the password of the signed-in user, or sets the first one, and reads the
 * queries again. The caller refreshes the page, because the dialog closes with it.
 */
export function useSetPassword() {
	const client = useQueryClient()

	const router = useRouter()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: setPassword,
		onSuccess: () => client.invalidateQueries({ queryKey: accountKeys.all }),
		onError: (error) => {
			if (isOldState(error, 'password_exists')) router.refresh()
		},
	})
}

/** Removes the password of the signed-in user, and reads the account again. */
export function useRemovePassword() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: removePassword,
		onSuccess: readAgain,
	})
}

/** Emails the signed-in user a new link that verifies the email. */
export function useSendVerificationEmail() {
	const router = useRouter()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: sendVerificationEmail,
		onError: (error) => {
			if (isOldState(error, 'email_verified')) router.refresh()
		},
	})
}

/** Starts adding an authenticator app. The caller keeps the secret it returns. */
export function useStartTotpSetup() {
	return useMutation({ mutationFn: startTotpSetup, meta: { inlineError: true } })
}

/** Turns on the authenticator app, and reads the account again. */
export function useConfirmTotp() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: confirmTotp,
		onSuccess: readAgain,
	})
}

/** Removes the authenticator app, and reads the account again. */
export function useRemoveTotp() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: removeTotp,
		onSuccess: readAgain,
	})
}

/** Turns the emailed codes on or off, and reads the account again. */
export function useSetEmailCodes() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: setEmailCodes,
		onSuccess: readAgain,
	})
}

/** Makes new recovery codes, and reads the account again. The caller shows the codes. */
export function useGenerateRecoveryCodes() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: generateRecoveryCodes,
		onSuccess: () => {
			void readAgain()
		},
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

/** Disconnects an account, removes it from the cached list, and reads the account again. */
export function useUnlinkIdentity() {
	const client = useQueryClient()

	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: unlinkIdentity,
		onSuccess: (_, provider: SignInProvider) => {
			client.setQueryData<Identity[]>(accountKeys.identities, (identities) =>
				identities?.filter((identity) => identity.provider !== provider),
			)

			void readAgain()
		},
	})
}

/** Ends every session of the signed-in user but this one, and reads the account again. */
export function useSignOutElsewhere() {
	const readAgain = useReadAgain()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: signOutElsewhere,
		onSuccess: readAgain,
	})
}

/** Downloads the account of the signed-in user as a JSON file. */
export function useDownloadAccount() {
	return useMutation({ mutationFn: downloadAccount, meta: { inlineError: true } })
}

/** Deletes the account of the signed-in user, and loads `/login`. */
export function useDeleteAccount() {
	return useMutation({ mutationFn: deleteAccount, meta: { inlineError: true } })
}
