import { Checkbox, CheckboxField } from 'ui/checkbox'
import { Label } from 'ui/fieldset'

export default function CheckboxPlayground() {
	return (
		<CheckboxField>
			<Checkbox defaultChecked />
			<Label>Email me a weekly summary</Label>
		</CheckboxField>
	)
}
