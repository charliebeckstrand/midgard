import { Control } from 'ui/control'
import { Label } from 'ui/fieldset'
import { Input } from 'ui/input'

export default function ControlPlayground() {
	return (
		<Control>
			<Label>Email</Label>
			<Input type="email" defaultValue="wade@example.com" />
		</Control>
	)
}
