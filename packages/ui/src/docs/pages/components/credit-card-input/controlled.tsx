import { useState } from 'react'
import { CreditCardInput } from 'ui/credit-card-input'

export default function Controlled() {
	const [value, setValue] = useState('4242424242424242')

	return <CreditCardInput aria-label="Card number" value={value} onValueChange={setValue} />
}
