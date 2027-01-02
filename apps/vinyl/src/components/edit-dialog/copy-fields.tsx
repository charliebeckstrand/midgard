import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Rating } from 'ui/rating'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Textarea } from 'ui/textarea'
import type { VinylGrade, VinylRecord } from '../../types'
import { GRADES } from '../../utilities/grades'

const GRADE_NAMES = Object.entries(GRADES) as [VinylGrade, string][]

/** Props for {@link GradeField}. */
type GradeFieldProps = {
	name: 'mediaCondition' | 'sleeveCondition'
	label: string
	/** The record that the form edits. */
	record: VinylRecord
}

/**
 * The condition of the record or of its sleeve. The names of the grades are long,
 * so the field takes a row of its own where half a row cuts them. Discogs has no
 * way to clear a condition, so the user can only clear one that is not saved.
 */
function GradeField({ name, label, record }: GradeFieldProps) {
	return (
		<ColumnsItem span={{ initial: 2, sm: 1 }}>
			<Field name={name}>
				<Label>{label}</Label>

				<Listbox<VinylGrade>
					placeholder="Not set"
					clearable={record[name] === undefined}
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

/** The rating of the user, and the fields about the copy that the user owns. */
export function CopyFields({ record }: { record: VinylRecord }) {
	return (
		<Columns columns={2} gap="xl" align="start">
			<ColumnsItem span="full">
				<Field name="rating">
					<Label as="span">Rating</Label>

					{/* The target of a star is wider than the star. This puts the first star in line with the fields. */}
					<Rating className="-ms-0.5 pointer-coarse:-ms-3" />
				</Field>
			</ColumnsItem>

			<GradeField name="mediaCondition" label="Record condition" record={record} />

			<GradeField name="sleeveCondition" label="Sleeve condition" record={record} />

			<ColumnsItem span="full">
				<Field name="notes">
					<Label>Your notes</Label>
					<Textarea rows={3} resize="auto" />
				</Field>
			</ColumnsItem>
		</Columns>
	)
}
