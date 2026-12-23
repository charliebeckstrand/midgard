import { useId } from 'react'
import { Label } from 'ui/fieldset'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { plans } from './plans.ts'

// The radios share a name, and the name is unique on the page, so the radios of
// another group on the page stay a group of their own.
export default function RadioPlayground() {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan">
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio name={name} value={plan} defaultChecked={plan === 'Starter'} />
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
