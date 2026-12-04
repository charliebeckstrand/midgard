import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Flex } from 'ui/structure/flex'
import { dayNames } from '../../../data/calendar.ts'

const days = Object.entries(dayNames)
	.slice(0, 5)
	.map(([value, label]) => ({ value, label }))

// The mark takes the radius of its item (`rounded-[inherit]`). The first
// Button keeps the radius of its density step, and each day is a circle, so
// the mark changes its shape and its size while it travels. A Button is a
// stacking context, so its label paints over the mark (`relative z-1`), and
// while the mark travels, its Button goes under the others
// (`has-data-traveling:-z-1`) in a group that is `isolate`. The pressed
// Button takes the ink of a current item, which has enough contrast on the
// fill of the mark.
const ITEM = 'has-data-traveling:-z-1 aria-pressed:text-zinc-950 dark:aria-pressed:text-white'

export default function Shapes() {
	const [day, setDay] = useState('any')

	return (
		<MarkScope>
			<fieldset aria-label="Delivery day" className="isolate">
				<Flex gap="xs" wrap>
					<Button
						variant="plain"
						aria-pressed={day === 'any'}
						onClick={() => setDay('any')}
						className={ITEM}
					>
						{day === 'any' && <Mark className="rounded-[inherit]" />}
						<span className="relative z-1">Any weekday</span>
					</Button>
					{days.map(({ value, label }) => (
						<Button
							key={value}
							variant="plain"
							aria-pressed={day === value}
							onClick={() => setDay(value)}
							className={`aspect-square rounded-full ${ITEM}`}
						>
							{day === value && <Mark className="rounded-[inherit]" />}
							<span className="relative z-1">{label}</span>
						</Button>
					))}
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
