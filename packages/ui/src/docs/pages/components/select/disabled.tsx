import { Field, Label } from 'ui/fieldset'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { countries, countryName } from './countries.ts'

export default function Disabled() {
	return (
		<Field>
			<Label>Country</Label>
			<Select disabled defaultValue="ca" displayValue={countryName}>
				{countries.map((country) => (
					<SelectOption key={country.code} value={country.code}>
						<SelectLabel>{country.label}</SelectLabel>
					</SelectOption>
				))}
			</Select>
		</Field>
	)
}
