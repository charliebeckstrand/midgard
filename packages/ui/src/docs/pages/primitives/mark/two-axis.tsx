import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Columns } from 'ui/structure/columns'
import { MarkSpeedContext } from '../../../../primitives/mark/context.ts'

const numbers = Array.from({ length: 16 }, (_, index) => index + 1)

// The mark travels along the row and the column at the same time, as the mark of a day in a calendar does.
// While it travels, its item goes under the other items, so their numbers paint over it.
// With `slowMotion` on, the travel plays at a quarter of its speed.
export default function TwoAxis({ slowMotion }: { slowMotion: boolean }) {
	const [current, setCurrent] = useState(6)

	return (
		<MarkSpeedContext value={slowMotion ? 0.25 : 1}>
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
							aria-pressed={number === current}
							onClick={() => setCurrent(number)}
							className="relative size-10 tabular-nums has-data-traveling:-z-1"
						>
							{number === current && <Mark />}
							<span className="relative z-1">{number}</span>
						</Button>
					))}
				</Columns>
			</MarkScope>
		</MarkSpeedContext>
	)
}
