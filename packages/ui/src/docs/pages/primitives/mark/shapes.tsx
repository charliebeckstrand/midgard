import { useState } from 'react'
import { Button } from 'ui/button'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { dayNames } from '../../../data/calendar.ts'

const days = Object.entries(dayNames)
	.slice(0, 6)
	.map(([value, label]) => ({ value, label }))

// The mark takes the radius of its item (`rounded-[inherit]`), and the items
// have different forms: a card with two lines and the radius of a Button, a
// circle for each day, and a wide pill. Thus each travel changes the width,
// the height, and the corners of the mark in one motion. Each day has a width
// in `em`, so each circle has one size at each density step, and the circles
// wrap in a narrow frame. The outline of each Button shows its form before the
// mark arrives. A Button is a stacking context, so its label paints over the
// mark (`relative z-1`), and while the mark travels, its Button goes under the
// others (`has-data-traveling:-z-1`) in a group that is `isolate`. The pressed
// Button takes the ink of a current item, which has enough contrast on the
// fill of the mark.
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
							Today <span className="font-normal">By 6:00 PM</span>
						</span>
					</Button>
					<Stack gap="xs">
						<Flex gap="xs" wrap>
							{days.map(({ value, label }) => (
								<Button
									key={value}
									{...item(value)}
									className={`aspect-square w-[4em] rounded-full ${ITEM}`}
								>
									{day === value && <Mark className="rounded-[inherit]" />}
									<span className="relative z-1">{label}</span>
								</Button>
							))}
						</Flex>
						<Button {...item('any')} className={`w-full rounded-full ${ITEM}`}>
							{day === 'any' && <Mark className="rounded-[inherit]" />}
							<span className="relative z-1">Any day</span>
						</Button>
					</Stack>
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
