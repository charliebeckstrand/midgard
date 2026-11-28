import { Description, Field, Label } from 'ui/fieldset'
import { Slider } from 'ui/slider'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Storage limit</Label>
			<Description>Your plan sets the storage limit.</Description>
			<Slider readOnly defaultValue={40} />
		</Field>
	)
}
