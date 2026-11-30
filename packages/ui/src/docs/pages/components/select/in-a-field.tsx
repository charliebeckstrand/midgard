import { Description, Field, Label } from 'ui/fieldset'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stageWords } from './stages.ts'

const stages = Object.values(stageWords)

export default function InAField() {
	return (
		<Field>
			<Label>Stage</Label>
			<Description>Finance gets an email when the stage changes.</Description>
			<Select defaultValue={stageWords.awaiting} displayValue={(stage: string) => stage}>
				{stages.map((stage) => (
					<SelectOption key={stage} value={stage}>
						<SelectLabel>{stage}</SelectLabel>
					</SelectOption>
				))}
			</Select>
		</Field>
	)
}
