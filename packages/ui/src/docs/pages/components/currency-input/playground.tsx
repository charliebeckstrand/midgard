import { CurrencyInput } from 'ui/currency-input'

export default function CurrencyInputPlayground() {
	return <CurrencyInput aria-label="Amount" currency="USD" defaultValue={1234.56} />
}
