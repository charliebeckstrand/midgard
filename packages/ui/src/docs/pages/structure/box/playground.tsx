import { Button } from 'ui/button'
import { Box } from 'ui/structure/box'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

export default function BoxPlayground() {
	return (
		<Box p="lg">
			<Stack gap="sm" align="start">
				<Text>Your trial ends in 7 days.</Text>
				<Button>Upgrade</Button>
			</Stack>
		</Box>
	)
}
