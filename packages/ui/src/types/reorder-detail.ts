/**
 * The move of one item in a reorder: the key of the item, its index before
 * the move, and its index after the move. A reorder callback gets it as its
 * second argument, after the next order, so a consumer can save the move with
 * no diff of the two orders.
 *
 * @typeParam K - The type of the key of an item.
 */
export type ReorderDetail<K extends string | number = string> = {
	/** The key of the item that moved. */
	key: K
	/** The index of the item before the move. */
	from: number
	/** The index of the item after the move. */
	to: number
}
