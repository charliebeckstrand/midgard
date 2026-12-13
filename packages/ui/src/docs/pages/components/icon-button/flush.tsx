import { RotateCcw } from 'lucide-react'
import { IconButton } from 'ui/icon-button'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'

// A flush button in a line of text takes only the room of its glyph, so the line keeps the height of its text.
export default function Flush() {
	return (
		<Flex gap="sm" align="center">
			<IconButton variant="flush" icon={<RotateCcw />} aria-label="Sync again" tooltip />
			<Text>The last sync failed.</Text>
		</Flex>
	)
}
