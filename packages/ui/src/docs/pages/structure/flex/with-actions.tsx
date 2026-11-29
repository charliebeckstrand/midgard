import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'

export default function WithActions() {
	return (
		<Flex gap="md" justify="end">
			<Button variant="plain">Cancel</Button>
			<Button>Save changes</Button>
		</Flex>
	)
}
