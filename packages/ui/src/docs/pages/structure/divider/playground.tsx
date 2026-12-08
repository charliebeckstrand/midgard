import type { DividerProps } from 'ui/structure/divider'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'

export default function DividerPlayground(props: DividerProps) {
	return (
		<Flex align="center" className="h-12">
			<Divider {...props} />
		</Flex>
	)
}
