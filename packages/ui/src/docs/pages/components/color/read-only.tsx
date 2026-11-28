import { ColorPicker } from 'ui/color'
import { Field, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Accent color</Label>
			<ColorPicker readOnly defaultValue="#8b5cf6" />
		</Field>
	)
}
