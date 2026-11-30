import { useState } from 'react'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stageWords } from './stages.ts'

const stages = Object.values(stageWords)

export default function Controlled() {
	const [value, setValue] = useState<string | null>(stageWords.awaiting)

	return (
		<Select
			aria-label="Stage"
			value={value}
			onValueChange={setValue}
			displayValue={(stage) => stage}
		>
			{stages.map((stage) => (
				<SelectOption key={stage} value={stage}>
					<SelectLabel>{stage}</SelectLabel>
				</SelectOption>
			))}
		</Select>
	)
}
