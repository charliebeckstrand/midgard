import { CurrencyInput } from 'ui/currency-input'
import { Field, Label } from 'ui/fieldset'
import { LocaleProvider } from 'ui/providers/locale'

export default function LocalePlayground() {
	return (
		<LocaleProvider locale="en-US" currency="USD">
			<Field>
				<Label>Invoice total</Label>
				<CurrencyInput defaultValue={1234.56} />
			</Field>
		</LocaleProvider>
	)
}
