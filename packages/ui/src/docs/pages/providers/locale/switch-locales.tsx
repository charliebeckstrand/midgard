import { useState } from 'react'
import { CurrencyInput } from 'ui/currency-input'
import { Field, Label } from 'ui/fieldset'
import { LocaleProvider } from 'ui/providers/locale'

export type LocalePreset = { locale: string; currency: string }

export default function SwitchLocales({ preset }: { preset: LocalePreset }) {
	const [amount, setAmount] = useState<number | null>(1234.56)

	return (
		<LocaleProvider locale={preset.locale} currency={preset.currency}>
			<Field>
				<Label>Invoice total</Label>
				<CurrencyInput value={amount} onValueChange={setAmount} />
			</Field>
		</LocaleProvider>
	)
}
