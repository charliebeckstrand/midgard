import { Button } from 'ui/button'
import { Input } from 'ui/input'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

// The focus ring travels on the springs of the mark, from the ring of the
// last element to the ring of the new one, and changes its shape on the way:
// from a ring inside the field to a ring outside the button below it. At rest,
// each element paints its own ring, so the ring never follows a scroll or a
// shift of the layout.
export default function Focus() {
	return (
		<Stack gap="sm">
			<Text tone="muted">Press Tab to move the focus.</Text>
			<Input aria-label="Order number" placeholder="Order number" />
			<Flex gap="sm" wrap>
				<Button>Find order</Button>
				<Button variant="outline">Export</Button>
				<Button variant="plain">Clear</Button>
			</Flex>
		</Stack>
	)
}
