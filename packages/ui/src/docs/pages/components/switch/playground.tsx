import { Label } from 'ui/fieldset'
import type { SwitchProps } from 'ui/switch'
import { Switch, SwitchField } from 'ui/switch'

export default function SwitchPlayground(props: SwitchProps) {
	return (
		<SwitchField>
			<Switch defaultChecked {...props} />
			<Label>Email notifications</Label>
		</SwitchField>
	)
}
