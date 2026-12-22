import { Label } from 'ui/fieldset'
import { Switch, SwitchField } from 'ui/switch'

export default function SwitchPlayground() {
	return (
		<SwitchField>
			<Switch defaultChecked />
			<Label>Email notifications</Label>
		</SwitchField>
	)
}
