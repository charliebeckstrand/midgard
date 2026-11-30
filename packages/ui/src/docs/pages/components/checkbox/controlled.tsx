import { useState } from 'react'
import { Checkbox, CheckboxField } from 'ui/checkbox'
import { Label } from 'ui/fieldset'

export default function Controlled() {
	const [checked, setChecked] = useState(true)

	return (
		<CheckboxField>
			<Checkbox checked={checked} onChange={(event) => setChecked(event.target.checked)} />
			<Label>Email me a weekly summary</Label>
		</CheckboxField>
	)
}
