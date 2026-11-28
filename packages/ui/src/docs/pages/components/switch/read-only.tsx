import { Description, Label } from 'ui/fieldset'
import { Switch, SwitchField } from 'ui/switch'

export default function ReadOnly() {
	return (
		<SwitchField>
			<Switch readOnly defaultChecked />
			<Label>Single sign-on</Label>
			<Description>Your organization manages single sign-on.</Description>
		</SwitchField>
	)
}
