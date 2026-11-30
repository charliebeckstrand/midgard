import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Switch, SwitchField } from 'ui/switch'

export default function Controlled() {
	const [checked, setChecked] = useState(true)

	return (
		<SwitchField>
			<Switch checked={checked} onChange={(event) => setChecked(event.target.checked)} />
			<Label>Email notifications</Label>
		</SwitchField>
	)
}
