import type { OdometerProps } from 'ui/odometer'
import { Odometer } from 'ui/odometer'
import { Text } from 'ui/text'

export default function OdometerPlayground(props: OdometerProps) {
	return (
		<Text size="lg">
			<Odometer {...props} />
		</Text>
	)
}
