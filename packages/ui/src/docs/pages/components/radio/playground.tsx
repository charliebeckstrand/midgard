import { useId } from 'react'
import { Label } from 'ui/fieldset'
import type { RadioProps } from 'ui/radio'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { planWords } from './plans.ts'

const plans = Object.values(planWords)

// The radios share a name, and the name is unique on the page, so the radios of
// another group on the page stay a group of their own.
export default function RadioPlayground(props: RadioProps) {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan">
			{plans.map((plan) => (
				<RadioField key={plan}>
					<Radio name={name} value={plan} defaultChecked={plan === planWords.starter} {...props} />
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>
	)
}
