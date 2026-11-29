import { Button } from 'ui/button'
import { Card } from 'ui/card'
import { Flex } from 'ui/structure/flex'
import { Spacer } from 'ui/structure/spacer'

export default function BetweenGroups() {
	return (
		<Card>
			<Flex gap="md" align="center">
				<Button variant="plain">Back</Button>
				<Spacer />
				<Button variant="plain">Cancel</Button>
				<Button>Save</Button>
			</Flex>
		</Card>
	)
}
