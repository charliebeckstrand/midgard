import type { QueryCache } from '@tanstack/react-query'

/**
 * Data that a server page read, with the time of the read. The page gives it
 * to a client query through {@link seededQuery}.
 */
export type Seed<Data> = {
	data: Data
	/** The time of the read, in milliseconds since the epoch. */
	readAt: number
}

/**
 * Marks `data` with the time of the read. Call it on the server, after the read
 * that gives `data`.
 *
 * @example
 * ```tsx
 * const users = await requireGateway('/api/users', () => bifrost.GET('/api/users'))
 *
 * return <UsersClient users={seed(users?.data ?? [])} />
 * ```
 */
export function seed<Data>(data: Data): Seed<Data> {
	return { data, readAt: Date.now() }
}

// The last data of the entry of each seed, when the entry left the cache.
const lastEntries = new WeakMap<Seed<unknown>, Seed<unknown>>()

/**
 * Keeps the last data of each seeded entry that leaves `cache`, for a return to
 * the page of its seed (see {@link seededQuery}).
 *
 * @internal
 */
export function keepSeededEntries(cache: QueryCache): void {
	cache.subscribe(({ type, query }) => {
		const seed = query.meta?.seed as Seed<unknown> | undefined

		const { data, dataUpdatedAt, isInvalidated } = query.state

		if (type !== 'removed' || seed === undefined || data === undefined) return

		// Invalid data is stale at any age, so the return fetches.
		lastEntries.set(seed, { data, readAt: isInvalidated ? 0 : dataUpdatedAt })
	})
}

/**
 * The options that put the read of a server page into a query: the data, its
 * time, and a `gcTime` of `0`. The `meta` holds the seed. Spread the options
 * into `useQuery`.
 *
 * @remarks
 * The entry stays only while a reader of it is mounted. When the page closes,
 * the cache drops the entry, so a revisit starts from the newer read of the
 * server and does not fetch again. A plain `initialData` fills only an empty
 * entry: a revisit shows the old copy and then fetches a second time.
 *
 * A back navigation can show a page that the router kept, with its old seed. The
 * query then starts from the last data of the entry of that seed, so it shows
 * each write to that entry. The query then fetches when that data is invalid, or
 * older than the `staleTime` of the app.
 *
 * Use it only for a key that one page reads. A second page that reads the same
 * key keeps its own copy.
 *
 * @example
 * ```ts
 * useQuery({ queryKey: usersKeys.all, queryFn: fetchUsers, ...seededQuery(users) })
 * ```
 */
export function seededQuery<Data>(seed: Seed<Data>) {
	// Functions, because the React Compiler keeps this result for as long as the
	// seed is the same. The query calls them when it makes the entry.
	const latest = () => (lastEntries.get(seed) ?? seed) as Seed<Data>

	return {
		initialData: () => latest().data,
		initialDataUpdatedAt: () => latest().readAt,
		gcTime: 0,
		meta: { seed },
	} as const
}
