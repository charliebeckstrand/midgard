import { useState } from 'react'
import { Mark, MarkScope } from 'ui/primitives/mark'
import { Flex } from 'ui/structure/flex'
import { dayNames } from '../../../data/calendar.ts'

const days = Object.entries(dayNames)
	.slice(0, 5)
	.map(([value, label]) => ({ value, label }))

const ITEM =
	'relative h-10 text-sm font-medium text-zinc-600 outline-offset-2 outline-blue-500 focus-visible:outline-2 aria-pressed:text-zinc-950 dark:text-zinc-400 dark:aria-pressed:text-white'

// The mark takes the shape of its item from CSS. A day gives it a circle
// through `className`, and the first item keeps the rounded box of the
// default. The mark changes its shape and its size while it travels.
export default function Shapes() {
	const [day, setDay] = useState('any')

	return (
		<MarkScope>
			<fieldset aria-label="Delivery day">
				<Flex gap="xs" wrap>
					<button
						type="button"
						aria-pressed={day === 'any'}
						onClick={() => setDay('any')}
						className={`${ITEM} rounded-lg px-3`}
					>
						{day === 'any' && <Mark />}
						<span className="relative z-1">Any weekday</span>
					</button>
					{days.map(({ value, label }) => (
						<button
							key={value}
							type="button"
							aria-pressed={day === value}
							onClick={() => setDay(value)}
							className={`${ITEM} aspect-square rounded-full`}
						>
							{day === value && <Mark className="rounded-full" />}
							<span className="relative z-1">{label}</span>
						</button>
					))}
				</Flex>
			</fieldset>
		</MarkScope>
	)
}
