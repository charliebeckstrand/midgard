import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { dayNames } from '../../../data/calendar.ts'

const days = Object.entries(dayNames)
	.slice(0, 6)
	.map(([value, label]) => ({ value, label }))

// The mark takes the radius of its item (`rounded-[inherit]`), and the items
// have different forms: a tall card with the radius of a Button, a circle for
// each day, and a wide pill. Thus each travel changes the width, the height,
// and the corners of the mark in one motion. The outline of each Button shows
// its form before the mark arrives. A Button is a stacking context, so its
// label paints over the mark (`relative z-1`), and while the mark travels, its
// Button goes under the others (`has-data-traveling:-z-1`) in a group that is
// `isolate`. The pressed Button takes the ink of a current item, and the
// second line of the card takes a muted ink, which both have enough contrast
// on the fill of the mark.
const ITEM = 'has-data-traveling:-z-1 aria-pressed:text-zinc-950 dark:aria-pressed:text-white'

export default function Shapes() {
	const [day, setDay] = useState('today')

	const item = (value: string) => ({
		variant: 'outline' as const,
		'aria-pressed': day === value,
		onClick: () => setDay(value),
	})

	return (
		<MarkScope>
			<fieldset aria-label="Delivery day" className="isolate">
				<Flex gap="xs" wrap align="stretch">
					<Button {...item('today')} className={ITEM}>
						{day === 'today' && <Mark className="rounded-[inherit]" />}
						<span className="relative z-1 flex flex-col items-start">
							Today
							<span className="font-normal text-zinc-600 dark:text-zinc-300">By 6:00 PM</span>
						</span>
					</Button>
					<Columns columns={6} gap="xs">
						{days.map(({ value, label }) => (
							<Button
								key={value}
								{...item(value)}
								className={`aspect-square w-full rounded-full ${ITEM}`}
							>
								{day === value && <Mark className="rounded-[inherit]" />}
								<span className="relative z-1">{label}</span>
							</Button>
						))}
						<ColumnsItem span="full">
							<Button {...item('any')} className={`w-full rounded-full ${ITEM}`}>
								{day === 'any' && <Mark className="rounded-[inherit]" />}
								<span className="relative z-1">Any day</span>
							</Button>
						</ColumnsItem>
					</Columns>
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
