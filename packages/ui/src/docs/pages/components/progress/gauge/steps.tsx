import { useState } from 'react'
import { Button } from 'ui/button'
import { ProgressGauge } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

const stages = [
	{ label: 'Backlog', value: 2, color: 'zinc' },
	{ label: 'Not started', value: 1, color: 'amber' },
	{ label: 'Working on', value: 3, color: 'blue' },
	{ label: 'Completed', value: 6, color: 'green' },
] as const

const COUNT = 8

export default function Steps() {
	const [fill, setFill] = useState<number>()

	return (
		<Stack gap="md">
			{(['flat', 'rounded'] as const).map((shape) => (
				<Flex key={shape} gap="md" align="center" wrap>
					{stages.map(({ label, value, color }) => (
						<ProgressGauge
							key={label}
							steps={{ count: COUNT, shape }}
							max={COUNT}
							value={fill ?? value}
							color={color}
							centerLabel={fill ?? value}
							aria-label={label}
						/>
					))}
				</Flex>
			))}
			<Flex gap="sm">
				<Button onClick={() => setFill(0)}>Empty</Button>
				<Button onClick={() => setFill(COUNT)}>Fill</Button>
			</Flex>
		</Stack>
	)
}
