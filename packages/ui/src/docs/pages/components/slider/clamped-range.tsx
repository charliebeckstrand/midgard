import { Field, Label } from 'ui/fieldset'
import { useDateFormat } from 'ui/providers/locale'
import { RangeSlider } from 'ui/slider'

export default function ClampedRange() {
	// The text of a time waits for hydration (`useDateFormat`). Until then the
	// slider gives no value text, and a reader hears the number of the value.
	const hourFormat = useDateFormat({ hour: 'numeric', minute: 'numeric' })

	return (
		<Field>
			<Label>Working hours</Label>
			<RangeSlider
				max={24}
				defaultValue={[9, 17]}
				allowCross={false}
				labels={['Start', 'End']}
				getValueText={hourFormat && ((value) => hourFormat.format(new Date(2026, 0, 1, value)))}
			/>
		</Field>
	)
}
