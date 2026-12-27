'use client'

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import type { NumbersStats } from '../api/stats-api'
import { readStats, recordResult } from '../api/stats-api'

/** The query of the stats of the reader, in one place, so the reader and the writer name the same entry. */
const statsQuery = queryOptions({ queryKey: ['numbers-stats'] as const, queryFn: readStats })

/**
 * The stats of the reader. The query runs only while `enabled`: the shared
 * query client sends a `401` to `/login`, so a reader with no session must send
 * no request.
 */
export function useStats(enabled: boolean) {
	return useQuery({ ...statsQuery, enabled })
}

/**
 * Reads the stats ahead of the Stats dialog. The menu reads them when it opens,
 * so the dialog opens with its stats. Call it only for a verified user, for the
 * reason of {@link useStats}.
 */
export function usePrefetchStats() {
	const client = useQueryClient()

	return useCallback(() => void client.prefetchQuery(statsQuery), [client])
}

/**
 * Counts a finished run, and puts the stats of the answer into the cache. A
 * failure shows in a toast.
 */
export function useRecordResult() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: recordResult,
		onSuccess: async (stats) => {
			// A read that started before this answer would overwrite it with older stats.
			await client.cancelQueries({ queryKey: statsQuery.queryKey })

			client.setQueryData<NumbersStats>(statsQuery.queryKey, stats)
		},
	})
}
