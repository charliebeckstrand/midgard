import type { DefaultOptions } from '@tanstack/react-query'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import type { ToastInput } from 'ui/toast'
import { RequestError } from '../auth/request-error'
import { expireSession, signInPath } from '../auth/return-path'
import { hasSecondStepDialog } from '../auth/second-step-request'
import { keepSeededEntries } from '../queries/seed'

/** The `meta` of a mutation in an app. */
export type AppMutationMeta = {
	/**
	 * The page shows the error of this mutation in place, so no toast shows it.
	 * An error that ends the session still goes to `/login`.
	 */
	inlineError?: boolean
}

declare module '@tanstack/react-query' {
	interface Register {
		mutationMeta: AppMutationMeta
	}
}

type AppQueryClientOptions = {
	/** The query defaults of the app. */
	queries?: DefaultOptions['queries']
	/** Shows a toast, such as the `toast` of `useToast`. */
	toast: (data: ToastInput) => string
	/**
	 * Gives the title of the toast of a failed mutation. The client calls it when
	 * the mutation fails, so the title is in the language of the reader at that
	 * time, also after a change of the locale.
	 */
	failureTitle: () => string
}

/**
 * Whether the page must go to the sign-in page. A `401` means that the session
 * ended. A session can also wait for its second step, for example after a
 * sign-in in another tab. A page without a `SecondStepDialog` asks for that step
 * only on `/login`.
 */
function needsSignIn(error: Error): boolean {
	if (!(error instanceof RequestError)) return false

	const waits = error.code === 'second_step_required' && !hasSecondStepDialog()

	return error.status === 401 || waits
}

// Goes to the sign-in page, which brings the user back.
function redirectSignedOut(error: Error): boolean {
	// Too many wrong passwords ended the session, and the sign-in page says so.
	if (error instanceof RequestError && error.code === 'sign_in_expired') {
		expireSession()

		return true
	}

	if (!needsSignIn(error)) return false

	window.location.assign(signInPath())

	return true
}

/** How many times a failed query tries again, as the default of TanStack Query. */
const RETRIES = 3

/**
 * Whether the gateway refused the request. A refusal is the same on each try.
 * A timeout (`408`) and a rate limit (`429`) can pass on a later try.
 */
function isRefusal(error: Error): boolean {
	return (
		error instanceof RequestError &&
		error.status < 500 &&
		error.status !== 408 &&
		error.status !== 429
	)
}

/**
 * Restarts the fetch of an entry when a write with `setQueryData` lands in it,
 * such as the answer of a mutation. That fetch started before the change, so its
 * answer would put the old data back. The new fetch reads the change.
 */
function refetchAfterWrites(client: QueryClient): void {
	client.getQueryCache().subscribe((event) => {
		if (event.type !== 'updated' || event.action.type !== 'success') return

		const { queryKey, state } = event.query

		if (!event.action.manual || state.fetchStatus === 'idle') return

		void client.invalidateQueries({ queryKey, exact: true, refetchType: 'all' })
	})
}

/**
 * Makes the `QueryClient` of an app. A query or a mutation that fails with a
 * `401` sends the page to `/login`. A session that waits for its second step
 * does too, on a page without a `SecondStepDialog`. A mutation whose wrong tries
 * ended the session goes to `/login?expired=true`. Any other failed mutation
 * shows its error in a toast, unless its `meta` sets `inlineError`.
 *
 * A query that the gateway refuses fails at once, so an ended session goes to
 * `/login` with no wait. Any other failed query tries again.
 *
 * A write with `setQueryData` to an entry with a fetch in flight restarts the
 * fetch, so an older answer never hides the change.
 *
 * @remarks
 * `AppProviders` makes the client, and an app does not call this function. A
 * failed query shows nothing here, because the page that reads the query shows
 * its state.
 */
export function createAppQueryClient({
	queries,
	toast,
	failureTitle,
}: AppQueryClientOptions): QueryClient {
	const queryCache = new QueryCache({ onError: redirectSignedOut })

	keepSeededEntries(queryCache)

	const client = new QueryClient({
		defaultOptions: {
			queries: {
				retry: (failures, error) => failures < RETRIES && !isRefusal(error),
				...queries,
			},
		},
		queryCache,
		mutationCache: new MutationCache({
			onError: (error, _variables, _result, mutation) => {
				if (redirectSignedOut(error) || mutation.meta?.inlineError) return

				toast({ severity: 'error', title: failureTitle(), description: error.message })
			},
		}),
	})

	refetchAfterWrites(client)

	return client
}

/**
 * The error of the mutation that started last, or `null` when it did not fail.
 * A card that runs several mutations shows this one error, so a later success
 * clears the error of an earlier failure.
 *
 * @example
 * ```tsx
 * const error = latestError(add, remove)
 * ```
 */
export function latestError(
	...mutations: Array<{ error: Error | null; submittedAt: number }>
): Error | null {
	let latest: { error: Error | null; submittedAt: number } | undefined

	for (const mutation of mutations) {
		if (latest === undefined || mutation.submittedAt > latest.submittedAt) latest = mutation
	}

	return latest?.error ?? null
}
