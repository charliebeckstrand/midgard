import type { CreditCardInputProps } from 'ui/credit-card-input'
import { CreditCardInput } from 'ui/credit-card-input'

export default function CreditCardInputPlayground(props: CreditCardInputProps) {
	return <CreditCardInput aria-label="Card number" defaultValue="4242424242424242" {...props} />
}
