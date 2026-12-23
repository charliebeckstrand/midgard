import { Odometer } from 'ui/odometer'
import { Text } from 'ui/text'

export default function OdometerPlayground() {
	return (
		<Text size="lg">
			<Odometer value={1284} />
		</Text>
	)
}
