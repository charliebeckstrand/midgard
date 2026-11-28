import { useState } from 'react'
import { Checkbox, CheckboxField } from 'ui/checkbox'
import { Label } from 'ui/fieldset'

export default function Controlled() {
	const [subscribed, setSubscribed] = useState(true)

	return (
		<CheckboxField>
			<Checkbox checked={subscribed} onChange={(event) => setSubscribed(event.target.checked)} />
			<Label>Email me product updates</Label>
		</CheckboxField>
	)
}
