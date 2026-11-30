import { useId, useState } from 'react'
import { Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { planWords } from './plans.ts'

const plans = Object.values(planWords)

export default function Controlled() {
	const name = useId()

	const [value, setValue] = useState<string>(planWords.starter)

	return (
		<RadioGroup aria-label="Plan">
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio
						name={name}
						value={plan}
						checked={value === plan}
						onChange={(event) => setValue(event.target.value)}
					/>
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
