import { Plus } from 'lucide-react'
import { Code } from 'ui/code'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

const sizes = ['xs', 'sm', 'md', 'lg', 'xl'] as const

export default function Sizes() {
	return (
		<Flex gap="lg" wrap>
			{sizes.map((size) => (
				<Stack key={size} gap="sm" align="center">
					<Icon icon={<Plus />} size={size} />
					<Code size="sm">{size}</Code>
				</Stack>
			))}
		</Flex>
	)
}
