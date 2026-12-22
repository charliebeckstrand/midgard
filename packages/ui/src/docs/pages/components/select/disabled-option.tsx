import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stages } from './stages.ts'

export default function DisabledOption() {
	return (
		<Select
			aria-label="Stage"
			defaultValue="Awaiting approval from finance"
			displayValue={(stage) => stage}
		>
			{stages.map((stage) => (
				<SelectOption key={stage} value={stage} disabled={stage === 'Ordered'}>
					<SelectLabel>{stage}</SelectLabel>
				</SelectOption>
			))}
		</Select>
	)
}
