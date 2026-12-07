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
	{
		value: 'enterprise',
		label: 'Enterprise',
		description: 'All of Business, and single sign-on.',
	},
]

export default function CardColumns() {
	const name = useId()

	return (
		<RadioGroup aria-label="Plan" columns={{ initial: 1, md: 2 }}>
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
