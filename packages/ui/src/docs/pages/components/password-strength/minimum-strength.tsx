import { useState } from 'react'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import { PasswordInput } from 'ui/password-input'
import type { StrengthLevel } from 'ui/password-strength'
import { PasswordStrength } from 'ui/password-strength'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

export default function MinimumStrength() {
	const [password, setPassword] = useState('')

	const [level, setLevel] = useState<StrengthLevel>('empty')

	return (
		<Stack gap="md">
			<Field>
				<Label>Password</Label>
				<PasswordInput
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					placeholder="Enter password"
					autoComplete="new-password"
				/>
				<PasswordStrength
					value={password}
					onStrengthChange={(strength) => setLevel(strength.level)}
				/>
			</Field>
			<Flex>
				<Button disabled={level !== 'good' && level !== 'strong'}>Create account</Button>
			</Flex>
		</Stack>
	)
}
