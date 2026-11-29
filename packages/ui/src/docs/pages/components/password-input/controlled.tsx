import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { PasswordInput } from 'ui/password-input'

export default function Controlled() {
	const [password, setPassword] = useState('')

	const [visible, setVisible] = useState(false)

	return (
		<Field>
			<Label>Password</Label>
			<PasswordInput
				value={password}
				onChange={(event) => setPassword(event.target.value)}
				visible={visible}
				onVisibleChange={setVisible}
			/>
		</Field>
	)
}
