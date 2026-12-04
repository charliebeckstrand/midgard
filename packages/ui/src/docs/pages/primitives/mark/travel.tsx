import { useState } from 'react'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Flex } from 'ui/structure/flex'
import { orderStatuses } from '../../../data/commerce.ts'

const filters = [
	{ value: 'all', label: 'All' },
	...Object.entries(orderStatuses).map(([value, label]) => ({ value, label })),
]

// The mark of the current filter travels to the next one. Its leading edge
// moves first, so the mark stretches on the way and settles on the item.
export default function Travel() {
	const [filter, setFilter] = useState('all')

	return (
		<MarkScope>
			<fieldset aria-label="Order status">
				<Flex gap="xs" wrap>
					{filters.map(({ value, label }) => (
						<button
							key={value}
							type="button"
							aria-pressed={filter === value}
							onClick={() => setFilter(value)}
							className="relative rounded-lg px-3 py-1.5 pointer-coarse:min-h-11 text-sm font-medium text-zinc-600 outline-offset-2 outline-blue-500 focus-visible:outline-2 aria-pressed:text-zinc-950 dark:text-zinc-400 dark:aria-pressed:text-white"
						>
							{filter === value && <Mark />}
							<span className="relative z-1">{label}</span>
						</button>
					))}
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
