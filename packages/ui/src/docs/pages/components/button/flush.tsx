import { ArrowRight } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

// The padding of a flush button takes no room, so its label starts at the edge of the text above it.
export default function Flush() {
	return (
		<Stack gap="sm">
			<Text>The report for October is ready.</Text>
			<Button variant="flush" suffix={<Icon icon={<ArrowRight />} />}>
				Read the report
			</Button>
		</Stack>
	)
}
