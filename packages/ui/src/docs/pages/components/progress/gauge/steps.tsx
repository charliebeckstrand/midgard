import { Flex } from 'ui/flex'
import { ProgressGauge } from 'ui/progress'

const stages = [
	{ label: 'Backlog', value: 2, color: 'zinc' },
	{ label: 'Not started', value: 1, color: 'amber' },
	{ label: 'Working on', value: 3, color: 'blue' },
	{ label: 'Completed', value: 6, color: 'green' },
] as const

export default function Steps() {
	return (
		<Flex gap="md" align="center" wrap>
			{stages.map(({ label, value, color }) => (
				<ProgressGauge
					key={label}
					steps={8}
					max={8}
					value={value}
					color={color}
					centerLabel={value}
					aria-label={label}
				/>
			))}
		</Flex>
	)
}
