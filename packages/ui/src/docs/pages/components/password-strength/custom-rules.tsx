import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { PasswordInput } from 'ui/password-input'
import type { PasswordRule } from 'ui/password-strength'
import { PasswordStrength, defaultPasswordRules } from 'ui/password-strength'

const rules: PasswordRule[] = [
	...defaultPasswordRules,
	{ id: 'lowercase', label: 'One lowercase letter', test: (value) => /[a-z]/.test(value) },
]

export default function CustomRules() {
	const [password, setPassword] = useState('')

	return (
		<Field>
			<Label>Password</Label>
			<PasswordInput
				value={password}
				onChange={(event) => setPassword(event.target.value)}
				placeholder="Enter password"
				autoComplete="new-password"
			/>
			<PasswordStrength value={password} rules={rules} />
		</Field>
	)
}
