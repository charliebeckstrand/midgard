import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Columns } from 'ui/structure/columns'
import { MarkSpeedContext } from '../../../../primitives/mark/context.ts'

const numbers = Array.from({ length: 16 }, (_, index) => index + 1)

// The mark travels along the row and the column at the same time, as the mark of a day in a calendar does.
// With `slowMotion` on, the travel plays at a quarter of its speed.
export default function TwoAxis({ slowMotion }: { slowMotion: boolean }) {
	const [current, setCurrent] = useState(6)

	return (
		<MarkSpeedContext value={slowMotion ? 0.25 : 1}>
			{/* A MarkScope around the group: a mark travels only to a mark of its own scope. */}
			{/* The group is a stacking context (`isolate`), so an item can go under the other items. */}
			<MarkScope>
				<Columns
					columns={4}
					gap="xs"
					role="group"
					aria-label="Numbers"
					className="isolate self-start"
				>
					{numbers.map((number) => (
						<Button
							key={number}
							variant="plain"
							aria-current={number === current || undefined}
							onClick={() => setCurrent(number)}
							// The item is `relative`, so the mark fills it. While the mark travels, the item goes under the other items.
							// The focus ring is an outline outside the item, so the mark does not cover it.
							className="relative size-10 tabular-nums has-data-traveling:-z-1 focus-visible:ring-0 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-600 dark:focus-visible:outline-focus-500"
						>
							{/* The active item holds the mark. */}
							{number === current && <Mark />}
							{/* The label is `relative z-1`, so it paints over the mark. */}
							<span className="relative z-1">{number}</span>
						</Button>
					))}
				</Columns>
			</MarkScope>
		</MarkSpeedContext>
	)
}
