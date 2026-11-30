import { useState } from 'react'
import { NumberInput } from 'ui/number-input'

export default function Controlled() {
	const [value, setValue] = useState<number | null>(1)

	return <NumberInput aria-label="Quantity" min={0} value={value} onValueChange={setValue} />
}
