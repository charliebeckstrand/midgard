'use client'

import { useCallback, useMemo } from 'react'
import { type ControllableBinding, useControllableBinding } from '../../../hooks/use-controllable'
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
 * The toggle core that the series and the reference rules share. It keeps each
 * entry by its key, not by its position, and reads the hidden set back as the
 * current positions of those keys.
 *
 * @param keys - The unique identity of each entry, in list order.
 * @param binding - The controlled set of hidden keys, its default, and its
 * change report. Without it, the toggle owns the set and starts empty.
 * @internal
 */
function useKeyedToggle(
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

	// Held by content, so the derived set keeps its identity across a render that
	// hands new arrays with the same keys.
	const occurrences = useStableValue(keys, sameElements)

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

/**
 * Owns which series are toggled off, the legend interaction that every chart
 * shares. The emphasis of a hovered or focused legend entry is not here. The
 * frame owns it, so a legend hover does not run the chart body. The chart gives
 * the hidden set to the frame, because a hidden series cannot hold the emphasis.
 *
 * @remarks The toggle keeps each series by its key, not by its position. A
 * series list that drops or moves an entry therefore keeps each series on or
 * off as the reader left it. The controlled set and the report hold those keys,
 * as the `hiddenEntries` prop of the chart names them. The hidden set that the
 * chart reads holds the current positions of those keys. A repeated key names
 * each occurrence apart, as `keyByOccurrence` does.
 * @param keys - The identity of each series, in series order.
 * @param binding - The `hiddenEntries` triad of the chart.
 * @internal
 */
export function useChartSeriesToggle(
	keys: readonly string[],
	binding: ControllableBinding<ReadonlySet<string>>,
): ChartToggleSet {
	return useKeyedToggle(
		keyByOccurrence(keys).map(({ key }) => key),
		binding,
	)
}

/**
 * Which reference rules are toggled off: the reference chips' switchboard. It
 * carries no emphasis of its own. A chip's recede lives in the frame's
 * {@link ChartEmphasis} channel, reached only through the chip. The legend gates
 * that chip on this hidden set, so an off chip never recedes to a rule it just pulled.
 *
 * @remarks The toggle keeps each rule by its key ({@link ruleKeys}), not by its
 * position, as the series toggle does. A `reference` list that drops or moves a
 * rule therefore keeps each rule on or off as the reader left it.
 * @param keys - The unique key of each rule, in `reference` order.
 * @internal
 */
export function useChartReferenceToggle(keys: readonly string[]): ChartToggleSet {
	return useKeyedToggle(keys)
}
