import { useState } from 'react'
import { PasswordInput } from 'ui/password-input'

export default function Controlled() {
	const [value, setValue] = useState('correct-horse-battery')

	return (
		<PasswordInput
			aria-label="Password"
			placeholder="Enter password"
			value={value}
			onValueChange={setValue}
		/>
	)
}
