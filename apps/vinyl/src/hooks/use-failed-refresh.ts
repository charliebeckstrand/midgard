'use client'

import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'

type List = Pick<UseQueryResult, 'failureCount' | 'fetchStatus' | 'refetch'>

/**
 * The list if its last read failed. A local edit clears the query error but
 * keeps the failure count. A new read resets the count at the start, so keep
 * the last result until the read ends.
 */
export function useFailedRefresh(list: List): List | undefined {
	const [failed, setFailed] = useState(false)

	const current = list.fetchStatus === 'idle' ? list.failureCount > 0 : failed

	if (current !== failed) setFailed(current)

	return current ? list : undefined
}
