import { Combobox, ComboboxLabel, ComboboxOption } from 'ui/combobox'
import { topics } from '../../../data/topics.ts'

const options = [
	topics.accessibility,
	topics.designSystems,
	topics.performance,
	topics.serverRendering,
	topics.testing,
]

export default function Disabled() {
	return (
		<Combobox
			aria-label="Topic"
			disabled
			defaultValue={topics.accessibility}
			displayValue={(topic) => topic}
		>
			{options.map((topic) => (
				<ComboboxOption key={topic} value={topic}>
					<ComboboxLabel>{topic}</ComboboxLabel>
				</ComboboxOption>
			))}
		</Combobox>
	)
}
