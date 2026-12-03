import { useId } from 'react'
import { RadioCard, RadioGroup } from 'ui/radio'

const plans = [
	{ value: 'starter', label: 'Starter', description: 'One project and community support.' },
	{ value: 'team', label: 'Team', description: 'Ten projects and email support.' },
	{
		value: 'business',
		label: 'Business',
		description: 'No limit on projects, and a support call.',
	},
]

export default function SeparatedCards() {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan" variant="separated">
			{plans.map((plan) => (
				<RadioCard
					key={plan.value}
					name={name}
					value={plan.value}
					defaultChecked={plan.value === 'team'}
					title={plan.label}
					description={plan.description}
				/>
			))}
		</RadioGroup>
	)
}
