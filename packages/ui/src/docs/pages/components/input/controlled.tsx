import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'

export default function Controlled() {
	const [email, setEmail] = useState('wade@example.com')

	return (
		<Field>
			<Label>Email</Label>
			<Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
		</Field>
	)
}
