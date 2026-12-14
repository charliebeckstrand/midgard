import { useRef, useState } from 'react'
import { BadgeRemovable } from 'ui/badge'
import { Flex } from 'ui/structure/flex'
import { topics } from '../../../data/topics.ts'

const FILTERS = [topics.design, topics.research, topics.testing, topics.writing]

// One `onRemove` serves each chip through its `value`. The chip does not move
// the focus, so the list moves it to the next chip, or else to the chip before.
export default function Removable() {
	const [filters, setFilters] = useState(FILTERS)

	const buttons = useRef<(HTMLButtonElement | null)[]>([])

	const handleRemove = (index: number) => {
		const next = buttons.current[index + 1] ?? buttons.current[index - 1]

		next?.focus()

		setFilters((prev) => prev.filter((_, at) => at !== index))
	}

	return (
		<Flex role="list" gap="xs" wrap>
			{filters.map((filter, index) => (
				<BadgeRemovable
					key={filter}
					role="listitem"
					label={filter}
					color="blue"
					value={index}
					removeRef={(el) => {
						buttons.current[index] = el
					}}
					onRemove={handleRemove}
				/>
			))}
		</Flex>
	)
}
