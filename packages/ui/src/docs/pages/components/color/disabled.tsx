import { ColorPicker } from 'ui/color'
import { Field, Label } from 'ui/fieldset'

export default function Disabled() {
	return (
		<Field>
			<Label>Accent color</Label>
			<ColorPicker disabled defaultValue="#8b5cf6" />
		</Field>
	)
}
