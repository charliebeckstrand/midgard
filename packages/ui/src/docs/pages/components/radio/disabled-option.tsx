import { useId } from 'react'
import { Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { plans } from './plans.ts'

export default function DisabledOption() {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan">
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio
						name={name}
						value={plan}
						defaultChecked={plan === 'Starter'}
						disabled={plan === 'Enterprise'}
					/>
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
