import { Combobox, ComboboxLabel, ComboboxOption } from 'ui/combobox'
import { topics } from '../../../data/topics.ts'
import { topicOptions } from './topics.ts'

export default function ReadOnly() {
	return (
		<Combobox
			aria-label="Topic"
			readOnly
			defaultValue={topics.accessibility}
			displayValue={(topic) => topic}
		>
			{topicOptions.map((topic) => (
				<ComboboxOption key={topic} value={topic}>
					<ComboboxLabel>{topic}</ComboboxLabel>
				</ComboboxOption>
			))}
		</Combobox>
	)
}
