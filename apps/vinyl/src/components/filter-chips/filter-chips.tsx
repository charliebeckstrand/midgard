'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import { BadgeRemovable, BadgeRemovableGroup } from 'ui/badge'
import type { RecordFilter } from '../../utilities/record-filter'
import { FILTERS, FILTER_KEYS } from '../../utilities/record-filter'

/** Props for {@link FilterChips}. */
export type FilterChipsProps = {
	filter: RecordFilter
	onFilter: (filter: RecordFilter) => void
	/** The element that takes the focus when the last chip goes. */
	focusAfter: RefObject<HTMLElement | null>
}

/** The picks of the filter as chips that the user can remove. */
export function FilterChips({ filter, onFilter, focusAfter }: FilterChipsProps) {
	const buttons = useRef<(HTMLButtonElement | null)[]>([])

	const chips = FILTER_KEYS.flatMap((key) => (filter[key] ?? []).map((pick) => ({ key, pick })))

	return (
		// The records under the chips have 8 px of their own. With those, the space under the chips is
		// the space above them. The margin keeps the focus clear of the bar that stays above the chips.
		<div className="px-6 pb-2 [&_button]:scroll-mt-24">
			<BadgeRemovableGroup aria-label="Filters">
				{chips.map(({ key, pick }, index) => (
					<BadgeRemovable
						key={`${key} ${pick}`}
						role="listitem"
						label={FILTERS[key].toText(pick) ?? pick}
						removeRef={(button) => {
							buttons.current[index] = button
						}}
						onRemove={() => {
							const next = buttons.current[index + 1] ?? buttons.current[index - 1]

							;(next ?? focusAfter.current)?.focus()

							onFilter({ ...filter, [key]: filter[key]?.filter((other) => other !== pick) })
						}}
					/>
				))}
			</BadgeRemovableGroup>
		</div>
	)
}
