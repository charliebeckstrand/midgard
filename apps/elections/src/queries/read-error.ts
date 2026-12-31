import type { UseQueryResult } from '@tanstack/react-query'
import type { ReadError } from '../components/retry-alert'

/**
 * The error of a read, or `null` when the caller accepts the data in hand
 * or no read failed. The Drawer checks for success so a failed refresh
 * still gives a warning. A read again of a query with no data clears its error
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
