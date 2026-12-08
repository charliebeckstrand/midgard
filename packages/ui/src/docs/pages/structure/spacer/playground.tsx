import { Button } from 'ui/button'
import { Card } from 'ui/card'
import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import type { SpacerProps } from 'ui/structure/spacer'
import { Spacer } from 'ui/structure/spacer'

export default function SpacerPlayground(props: SpacerProps) {
	return (
		<Card>
			<Flex align="center">
				<Heading level={3}>Team members</Heading>
				<Spacer {...props} />
				<Button>Invite</Button>
			</Flex>
		</Card>
	)
}
