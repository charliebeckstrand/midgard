import { Field, Label, Message } from 'ui/fieldset'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stageWords } from './stages.ts'

const stages = Object.values(stageWords)

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Stage</Label>
			<Select placeholder="Select a stage" displayValue={(stage: string) => stage}>
				{stages.map((stage) => (
					<SelectOption key={stage} value={stage}>
						<SelectLabel>{stage}</SelectLabel>
					</SelectOption>
				))}
			</Select>
			<Message>Select a stage.</Message>
		</Field>
	)
}
