import { useState } from 'react'
import { CurrencyInput } from 'ui/currency-input'

export default function Controlled() {
	const [value, setValue] = useState<number | null>(1234.56)

	return <CurrencyInput aria-label="Amount" currency="USD" value={value} onValueChange={setValue} />
}
