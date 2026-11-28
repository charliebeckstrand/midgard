import { Checkbox, CheckboxField } from 'ui/checkbox'
import { Description, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<CheckboxField>
			<Checkbox readOnly defaultChecked />
			<Label>Accept the terms of service</Label>
			<Description>You accepted the terms of service when you signed up.</Description>
		</CheckboxField>
	)
}
