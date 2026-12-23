import { ColorPicker } from 'ui/color'
import { Field, Label } from 'ui/fieldset'

export default function ColorPlayground() {
	return (
		<Field>
			<Label>Accent color</Label>
			<ColorPicker defaultValue="#8b5cf6" />
		</Field>
	)
}
