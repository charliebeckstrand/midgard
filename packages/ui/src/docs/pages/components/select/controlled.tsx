import { useState } from 'react'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { stages } from './stages.ts'

export default function Controlled() {
	const [value, setValue] = useState<string | null>('Awaiting approval from finance')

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
