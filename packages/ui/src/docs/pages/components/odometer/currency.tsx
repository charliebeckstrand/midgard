import { Odometer } from 'ui/odometer'
import { useFormat } from 'ui/providers/locale'
import { Text } from 'ui/text'

export default function Currency() {
	const format = useFormat({ type: 'currency' })

	return (
		<Text size="lg">
			<Odometer value={48_215.67} formatValue={format} />
		</Text>
	)
}
