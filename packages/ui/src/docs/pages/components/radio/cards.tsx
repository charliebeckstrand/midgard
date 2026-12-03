import { useId } from 'react'
import { RadioCard, RadioGroup } from 'ui/radio'

const speeds = [
	{ value: 'standard', label: 'Standard', description: 'Arrives in 5 to 7 business days.' },
	{ value: 'express', label: 'Express', description: 'Arrives in 2 business days.' },
	{ value: 'overnight', label: 'Overnight', description: 'Arrives on the next business day.' },
]

export default function Cards() {
	const name = useId()

	return (
		<RadioGroup aria-label="Shipping speed">
			{speeds.map((speed) => (
				<RadioCard
					key={speed.value}
					name={name}
					value={speed.value}
					defaultChecked={speed.value === 'standard'}
					title={speed.label}
					description={speed.description}
				/>
			))}
		</RadioGroup>
	)
}
