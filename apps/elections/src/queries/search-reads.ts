import type { UseQueryResult } from '@tanstack/react-query'

/** The state of the races or places of a search. */
export type SearchReads = {
	loading: boolean
	retry: (() => void) | null
}

/** Retry only the reads that failed without data. A failed refresh still has results. */
export function searchReads(
	reads: readonly Pick<UseQueryResult, 'isPending' | 'isLoadingError' | 'refetch'>[],
): SearchReads {
	const failed = reads.filter((read) => read.isLoadingError)

	function retry() {
		for (const read of failed) void read.refetch()
	}

	return {
		loading: reads.some((read) => read.isPending),
		retry: failed.length === 0 ? null : retry,
	}
}
