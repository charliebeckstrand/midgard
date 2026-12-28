'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import { BadgeRemovable, BadgeRemovableGroup } from 'ui/badge'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import type { RecordFilter } from '../../utilities/record-filter'
import { FILTERS, FILTER_KEYS } from '../../utilities/record-filter'

/** Props for {@link FilterChips}. */
export type FilterChipsProps = {
	filter: RecordFilter
	onFilter: (filter: RecordFilter) => void
	/** How many of the records match, in words. A phone shows it here, and a wide screen under the records. */
	result: string
	/** The button that opens the filter. It takes the focus when the last chip goes. */
	filterButton: RefObject<HTMLButtonElement | null>
}

/** The picks of the filter as chips that the user can remove, and on a phone, how many records they leave. */
export function FilterChips({ filter, onFilter, result, filterButton }: FilterChipsProps) {
	const buttons = useRef<(HTMLButtonElement | null)[]>([])

	const chips = FILTER_KEYS.flatMap((key) => (filter[key] ?? []).map((pick) => ({ key, pick })))

	return (
		// The records under the chips have 8 px of their own. With those, the space under the count is
		// the space above it, also where the count has a line of its own on a phone.
		<Flex wrap align="center" gap="lg" className="px-6 pb-2">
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

							;(next ?? filterButton.current)?.focus()

							onFilter({ ...filter, [key]: filter[key]?.filter((other) => other !== pick) })
						}}
					/>
				))}
			</BadgeRemovableGroup>

			<Text tone="muted" className="sm:hidden">
				{result}
			</Text>
		</Flex>
	)
}
