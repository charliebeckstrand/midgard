import { useId } from 'react'
import { Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { planWords } from './plans.ts'

const plans = Object.values(planWords)

export default function DisabledOption() {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan">
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio
						name={name}
						value={plan}
						defaultChecked={plan === planWords.starter}
						disabled={plan === planWords.enterprise}
					/>
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
