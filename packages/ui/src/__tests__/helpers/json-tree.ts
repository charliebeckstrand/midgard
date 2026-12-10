import type { JsonValue } from '../../components/json-tree'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'

/**
 * Adds a `filler` array of `WINDOW_ABOVE` numbers after the entries of `data`,
 * so a `JsonTree` with `maxHeight` windows its rows. The filler matches no
 * search term of letters, and it stays closed at the default depth.
 */
export function makeLongJson(data: Record<string, JsonValue>): Record<string, JsonValue> {
	return { ...data, filler: Array.from({ length: WINDOW_ABOVE }, (_, index) => index) }
}
