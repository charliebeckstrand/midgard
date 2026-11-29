import { ProgressGauge } from 'ui/progress'
import { Flex } from 'ui/structure/flex'

const colors = ['zinc', 'red', 'amber', 'green', 'blue'] as const

export default function Color() {
	return (
		<Flex gap="md" align="center" wrap>
			{colors.map((color) => (
				<ProgressGauge key={color} color={color} value={75} aria-label="Upload progress" />
			))}
		</Flex>
	)
}
