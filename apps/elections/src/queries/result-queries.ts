'use client'

import type { QueryKey } from '@tanstack/react-query'
import { replaceEqualDeep, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'

// Keep the identity of the seed on a return to the same page.
const wrapped = new WeakMap<Seed<unknown>, Seed<Seed<unknown>>>()

function querySeed<Data>(seed: Seed<Data>): Seed<Seed<Data>> {
	const held = wrapped.get(seed) as Seed<Seed<Data>> | undefined

	if (held !== undefined) return held

	const value = { data: seed, readAt: seed.readAt }

	wrapped.set(seed, value)

	return value
}

function isSeed<Data>(value: unknown): value is Seed<Data> {
	return (
		typeof value === 'object' &&
		value !== null &&
		'data' in value &&
		'readAt' in value &&
		typeof value.readAt === 'number'
	)
}

function newer<Data>(
	candidate: Seed<Data>,
	held: Seed<Data>,
	revision?: (data: Data) => number,
): boolean {
	if (revision !== undefined) {
		const next = revision(candidate.data)
		const previous = revision(held.data)

		if (Number.isFinite(next) && Number.isFinite(previous) && next !== previous) {
			return next > previous
		}
	}

	return candidate.readAt > held.readAt
}

/**
 * The options of a result query, with a seed from the page or a read from the
 * API. Keep the time of the server read in the cache, separate from the age
 * of the query entry. A race also has the time of its last update at the source.
 */
export function useResultSeed<Data>(
	queryKey: QueryKey,
	seed: Seed<Data> | null,
	revision?: (data: Data) => number,
) {
	const client = useQueryClient()

	useEffect(() => {
		if (seed === null) return

		const held = client.getQueryData<Seed<Data>>(queryKey)

		if (held !== undefined && !newer(seed, held, revision)) return

		// The app query client restarts a pending read after the write. It can have newer results.
		client.setQueryData(queryKey, seed)
	}, [client, queryKey, seed, revision])

	return {
		...(seed === null ? {} : seededQuery(querySeed(seed))),
		select: (value: Seed<Data>) => value.data,
		// Compare every answer as it goes into the cache, even if it ended after a newer read.
		// The observer also calls this for the selected data, which has no read time.
		structuralSharing: (previous: unknown, next: unknown) =>
			isSeed<Data>(previous) && isSeed<Data>(next) && !newer(next, previous, revision)
				? previous
				: replaceEqualDeep(previous, next),
	}
}
