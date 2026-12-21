/**
 * Returns a copy of `items` with the item at `from` moved to index `to`. Does
 * not mutate the input.
 *
 * The caller must give indexes inside the list. Matches dnd-kit's `arrayMove`
 * for such indexes, without a runtime `@dnd-kit` import.
 */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
	const next = items.slice()

	next.splice(to, 0, ...next.splice(from, 1))

	return next
}

/**
 * The index that puts the item `key` back at its place in `origin`, in the list
 * `now` less that item. The list can change during a move: an item can come, go,
 * or change its place. The item thus goes after its nearest neighbor before it
 * in `origin` that `now` still holds, or else before its nearest neighbor after
 * it. With no neighbor left, it goes last.
 *
 * @param origin - The keys at the start of the move.
 * @param now - The keys now, with the item or without it.
 */
export function findReturnIndex(
	origin: readonly string[],
	now: readonly string[],
	key: string,
): number {
	const rest = now.filter((other) => other !== key)

	const at = origin.indexOf(key)

	const before = origin.slice(0, Math.max(at, 0)).findLast((other) => rest.includes(other))

	if (before !== undefined) return rest.indexOf(before) + 1

	const after = origin.slice(at + 1).find((other) => rest.includes(other))

	return after === undefined ? rest.length : rest.indexOf(after)
}
