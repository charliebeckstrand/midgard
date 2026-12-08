import type { PasswordStrengthProps } from 'ui/password-strength'
import { PasswordStrength } from 'ui/password-strength'

export default function PasswordStrengthPlayground(props: PasswordStrengthProps) {
	return <PasswordStrength {...props} value="Secret12" />
}
