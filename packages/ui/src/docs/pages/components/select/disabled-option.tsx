import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stageWords } from './stages.ts'

const stages = Object.values(stageWords)

export default function DisabledOption() {
	return (
		<Select aria-label="Stage" defaultValue={stageWords.awaiting} displayValue={(stage) => stage}>
			{stages.map((stage) => (
				<SelectOption key={stage} value={stage} disabled={stage === stageWords.ordered}>
					<SelectLabel>{stage}</SelectLabel>
				</SelectOption>
			))}
		</Select>
	)
}
