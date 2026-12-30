import type { UseQueryResult } from '@tanstack/react-query'
import type { ReadError } from '../components/retry-alert'

/**
 * The error of a read, or `null` when the data is available or
 * no read of it failed. A read again of a query with no data clears its error
 * until the read ends. Thus the count of errors holds the alert in place, and
 * its button shows the read.
 */
export function readError(
	read: Pick<UseQueryResult, 'errorUpdateCount' | 'refetch' | 'isFetching'>,
	loaded: boolean,
): ReadError | null {
	if (loaded || read.errorUpdateCount === 0) return null

	return { onRetry: () => void read.refetch(), retrying: read.isFetching }
}
