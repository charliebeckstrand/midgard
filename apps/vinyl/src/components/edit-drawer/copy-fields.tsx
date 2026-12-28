import { CurrencyInput } from 'ui/currency-input'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Textarea } from 'ui/textarea'
import type { VinylGrade } from '../../types'
import { GRADES } from '../../utilities/grades'
import { MAX_PRICE, MAX_TEXT } from '../../utilities/limits'
import type { RecordValues } from './record-form'

const GRADE_NAMES = Object.entries(GRADES) as [VinylGrade, string][]

/**
 * The condition of the record or of its sleeve. The names of the grades are long,
 * so the field takes a row of its own where half a row cuts them.
 */
function GradeField({ name, label }: { name: keyof RecordValues; label: string }) {
	return (
		<ColumnsItem span={{ initial: 2, sm: 1 }}>
			<Field name={name}>
				<Label>{label}</Label>

				<Listbox<VinylGrade>
					placeholder="Not set"
					clearable
					displayValue={(grade) => GRADES[grade]}
				>
					{GRADE_NAMES.map(([grade, gradeName]) => (
						<ListboxOption key={grade} value={grade}>
							<ListboxLabel>{gradeName}</ListboxLabel>
						</ListboxOption>
					))}
				</Listbox>
			</Field>
		</ColumnsItem>
	)
}

/** The fields about the copy that the user owns, but not its photos. */
export function CopyFields({ currency }: { currency: string }) {
	return (
		<Columns columns={{ initial: 2, lg: 4 }} gap="xl" align="start">
			<Field name="purchasedOn">
				<Label>Purchased</Label>
				<DatePicker input />
			</Field>

			<Field name="price">
				<Label>Price</Label>
				<CurrencyInput currency={currency} max={MAX_PRICE} />
			</Field>

			<GradeField name="mediaCondition" label="Record condition" />

			<GradeField name="sleeveCondition" label="Sleeve condition" />

			<ColumnsItem span="full">
				<Field name="store">
					<Label>Store</Label>
					<Input maxLength={MAX_TEXT} />
				</Field>
			</ColumnsItem>

			<ColumnsItem span="full">
				<Field name="notes">
					<Label>Your notes</Label>
					<Textarea rows={3} resize="auto" maxLength={MAX_TEXT} />
				</Field>
			</ColumnsItem>
		</Columns>
	)
}
