import { useState } from 'react'
import { MaskInput, phoneMask } from 'ui/mask-input'

export default function Controlled() {
	const [value, setValue] = useState('4155550132')

	return (
		<MaskInput
			mask={phoneMask()}
			aria-label="Phone"
			placeholder="(555) 555-0132"
			value={value}
			onValueChange={setValue}
		/>
	)
}
