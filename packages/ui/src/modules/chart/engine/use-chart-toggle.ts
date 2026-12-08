'use client'

import { useCallback, useMemo } from 'react'
import type { ControllableBinding } from '../../../hooks/use-controllable'
import { useControllableBinding } from '../../../hooks/use-controllable'
import { useStableValue } from '../../../hooks/use-stable-value'
import { keyByOccurrence } from '../../../utilities/key-by-occurrence'
import { sameElements, sameOptionalMembers } from '../../../utilities/same-elements'
import { toggleItem } from '../../../utilities/toggle-item'

/**
 * The state of a legend switchboard: the series or the reference rules toggled
 * off, and the toggle.
 *
 * @internal
 */
type ChartToggleSet = {
	/** Indexes toggled off. */
	hidden: ReadonlySet<number>
	/** Toggles an index on or off. */
	toggle: (index: number) => void
}

/** The hidden set when the caller gives none. */
const NO_KEYS: ReadonlySet<string> = new Set()

/**
 * Owns which entries of a legend switchboard are toggled off: the series of a
 * chart, or its reference rules. The emphasis of a hovered or focused legend
 * entry is not here. The frame owns it, so a legend hover does not run the
 * chart body. The chart gives the hidden set to the frame, because a hidden
 * series cannot hold the emphasis.
 *
 * @remarks The toggle keeps each entry by its key, not by its position. A list
 * that drops or moves an entry therefore keeps each entry on or off as the
 * reader left it. The controlled set and the report hold those keys, as the
 * `hiddenItems` prop of the chart names them. The hidden set that the chart
 * reads holds the current positions of those keys. A repeated key names each
 * occurrence apart, as `keyByOccurrence` does.
 * @param keys - The identity of each entry, in list order: the series key, or
 * the key of each rule ({@link ruleKeys}).
 * @param binding - The `hiddenItems` triad of the chart. Without it, the toggle
 * owns the set and starts empty.
 * @internal
 */
export function useChartToggle(
	keys: readonly string[],
	binding?: ControllableBinding<ReadonlySet<string>>,
): ChartToggleSet {
	// Held by content, so a controlled set that is new on each render of the
	// caller keeps one identity while its keys stay the same.
	const controlled = useStableValue(binding?.value, sameOptionalMembers)

	const [hiddenKeys, setHiddenKeys] = useControllableBinding(
		binding && { ...binding, value: controlled },
		NO_KEYS,
	)

	const unique = keyByOccurrence(keys).map(({ key }) => key)

	// Held by content, so the derived set keeps its identity across a render that
	// hands new arrays with the same keys.
	const occurrences = useStableValue(unique, sameElements)

	const hidden = useMemo(
		() =>
			new Set(
				occurrences.flatMap((key, index) => (hiddenKeys.has(key) ? [index] : [])),
			) as ReadonlySet<number>,
		[occurrences, hiddenKeys],
	)

	const toggle = useCallback(
		(index: number) => {
			const key = occurrences[index]

			if (key !== undefined) setHiddenKeys((prev) => toggleItem(prev, key))
		},
		[occurrences, setHiddenKeys],
	)

	return { hidden, toggle }
}
