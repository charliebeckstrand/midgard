import { useState } from 'react'
import { PasswordInput } from 'ui/password-input'

export default function Controlled() {
	const [value, setValue] = useState('correct-horse-battery')

	return (
		<PasswordInput
			aria-label="Password"
			placeholder="Enter password"
			value={value}
			onChange={(event) => setValue(event.target.value)}
		/>
	)
}
