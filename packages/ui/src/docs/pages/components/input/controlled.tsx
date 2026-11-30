import { useState } from 'react'
import { Input } from 'ui/input'

export default function Controlled() {
	const [value, setValue] = useState('wade@example.com')

	return (
		<Input
			aria-label="Email"
			placeholder="wade@example.com"
			value={value}
			onChange={(event) => setValue(event.target.value)}
		/>
	)
}
