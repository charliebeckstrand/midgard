/**
 * The first whole number in `(low, high]` that passes `test`. Each number after
 * one that passes must pass too. `high` is taken to pass, and `test` is not
 * called with it, so a search with no match gives `high`.
 *
 * For the first index of a sorted list that passes, search from `-1` to the
 * length of the list.
 *
 * @param low - The whole number before the first candidate.
 * @param high - The last candidate, and the answer when no earlier one passes.
 * @param test - Whether a candidate passes.
 */
export function bisect(low: number, high: number, test: (value: number) => boolean): number {
	let fails = low

	let passes = high

	while (passes - fails > 1) {
		const middle = Math.floor((fails + passes) / 2)

		if (test(middle)) passes = middle
		else fails = middle
	}

	return passes
}
