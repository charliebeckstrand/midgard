import { Button } from 'ui/button'
import type { BoxProps } from 'ui/structure/box'
import { Box } from 'ui/structure/box'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

export default function BoxPlayground(props: BoxProps) {
	return (
		<Box {...props}>
			<Stack gap="sm" align="start">
				<Text>Your trial ends in 7 days.</Text>
				<Button>Upgrade</Button>
			</Stack>
		</Box>
	)
}
