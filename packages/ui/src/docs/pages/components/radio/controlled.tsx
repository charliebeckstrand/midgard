import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { planWords } from './plans.ts'

const plans = Object.values(planWords)

export default function Controlled() {
	const [value, setValue] = useState<string | null>(planWords.starter)

	return (
		<RadioGroup aria-label="Plan" value={value} onValueChange={setValue}>
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio value={plan} />
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
