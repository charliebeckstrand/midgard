'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import type { Ban, Threat } from './security-api'
import { fetchBans, fetchThreats, removeBan, resolveThreat } from './security-api'

// Each mutation sets `inlineError`, because the page shows its error in place.

/** The query keys, in one place (see `usersKeys`). */
export const securityKeys = {
	threats: ['security', 'threats'] as const,
	bans: ['security', 'bans'] as const,
}

/** The newest threats. The server page seeds the first list (see `seededQuery`). */
export function useThreats(initial: Seed<Threat[]>) {
	return useQuery({
		queryKey: securityKeys.threats,
		queryFn: ({ signal }) => fetchThreats(signal),
		...seededQuery(initial),
	})
}

/** The bans in force. The server page seeds the first list (see `seededQuery`). */
export function useBans(initial: Seed<Ban[]>) {
	return useQuery({
		queryKey: securityKeys.bans,
		queryFn: ({ signal }) => fetchBans(signal),
		...seededQuery(initial),
	})
}

/** Resolves or reopens one threat, and writes the changed threat into the cached list. */
export function useResolveThreat() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
			resolveThreat(id, resolved),
		onSuccess: (updated) => {
			client.setQueryData<Threat[]>(securityKeys.threats, (threats) =>
				threats?.map((threat) => (threat.id === updated.id ? updated : threat)),
			)
		},
	})
}

/** Removes the ban on one address, and removes it from the cached list. */
export function useRemoveBan() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: (ip: string) => removeBan(ip),
		onSuccess: (_, ip) => {
			client.setQueryData<Ban[]>(securityKeys.bans, (bans) => bans?.filter((ban) => ban.ip !== ip))
		},
	})
}
