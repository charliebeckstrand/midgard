import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { PasswordInput } from 'ui/password-input'
import { Text } from 'ui/text'

export default function Controlled() {
	const [password, setPassword] = useState('')

	return (
		<>
			<Field>
				<Label>Password</Label>
				<PasswordInput value={password} onChange={(event) => setPassword(event.target.value)} />
			</Field>
			<Text>Value: {password || 'Empty'}</Text>
		</>
	)
}
