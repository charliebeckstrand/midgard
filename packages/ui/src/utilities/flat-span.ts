/**
 * The span, as a fraction of the value magnitude, at or below which a domain is
 * flat. It is some thousands of float steps, far below any visible difference.
 */
const FLAT_SPAN = 1e-12

/**
 * Whether the span from `low` to `high` is flat: zero, or inside the float
 * noise of the values (0.3 against 0.1 + 0.2).
 *
 * @internal
 */
export function isFlatSpan(low: number, high: number): boolean {
	return high - low <= Math.max(Math.abs(low), Math.abs(high)) * FLAT_SPAN
}
