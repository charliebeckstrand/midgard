import type { InputProps } from 'ui/input'
import { Input } from 'ui/input'

export default function InputPlayground(props: InputProps) {
	return (
		<Input
			aria-label="Email"
			placeholder="wade@example.com"
			defaultValue="wade@example.com"
			{...props}
		/>
	)
}
