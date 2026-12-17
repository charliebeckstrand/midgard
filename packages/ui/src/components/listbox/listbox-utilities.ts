import type { ReactNode } from 'react'
import { Fragment, createElement } from 'react'
import type { IntlShape } from '../../primitives/intl/types'
import { selectMessages } from '../../primitives/select/select-messages'
import { capitalizeFirst } from '../../utilities/capitalize-first'
import { hasBrowserModifier } from '../../utilities/modifier-keys'

/**
 * The label of the trigger. With `capitalize`, each selected value that is a
 * string takes a capital first letter, as each option label does. A node renders
 * as the caller wrote it.
 *
 * In `multiple` mode, a comma and a space join three or fewer values. Strings
 * join into one string. A node in the selection makes the join a node. More
 * values show as a count, in the language of `intl`.
 */
export function resolveLabel<T>({
	value,
	displayValue,
	multiple,
	capitalize = false,
	intl,
}: {
	value: T | T[] | undefined
	displayValue?: (value: T) => ReactNode
	multiple: boolean
	capitalize?: boolean
	intl: IntlShape
}): ReactNode {
	const display =
		displayValue && capitalize
			? (item: T) => {
					const label = displayValue(item)

					return typeof label === 'string' ? capitalizeFirst(label) : label
				}
			: displayValue

	if (multiple) {
		const values = Array.isArray(value) ? value : []

		if (values.length === 0) return undefined

		if (display && values.length <= 3) return joinLabels(values.map(display))

		return intl.formatMessage(selectMessages.selected, { count: values.length })
	}

	if (value !== undefined && !Array.isArray(value) && display) return display(value)

	return undefined
}

/** Joins the labels with a comma and a space: as one string where each is a string, else as a node. @internal */
function joinLabels(labels: ReactNode[]): ReactNode {
	if (labels.every((label) => typeof label === 'string')) return labels.join(', ')

	return labels.map((label, index) =>
		// The index keys each label, because a label has no identity of its own.
		createElement(Fragment, { key: index }, index > 0 ? ', ' : null, label),
	)
}

/**
 * Whether a key on the closed trigger opens the menu at an edge: Home at the
 * first option, End at the last (APG select-only combobox). A key with Ctrl,
 * Cmd, or Alt is for the browser.
 *
 * @internal
 */
export function isEdgeKey(
	event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): boolean {
	return (event.key === 'Home' || event.key === 'End') && !hasBrowserModifier(event)
}
