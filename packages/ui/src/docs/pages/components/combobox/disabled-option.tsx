import { Combobox, ComboboxLabel, ComboboxOption, useComboboxDeferredQuery } from 'ui/combobox'
import { foldText } from 'ui/core'
import { topics } from '../../../data/topics.ts'
import { topicOptions } from './topics.ts'

function MatchingTopics() {
	const query = foldText(useComboboxDeferredQuery())

	return topicOptions
		.filter((topic) => foldText(topic).includes(query))
		.map((topic) => (
			<ComboboxOption key={topic} value={topic} disabled={topic === topics.testing}>
				<ComboboxLabel>{topic}</ComboboxLabel>
			</ComboboxOption>
		))
}

export default function DisabledOption() {
	return (
		<Combobox
			aria-label="Topic"
			placeholder="Search topics"
			displayValue={(topic: string) => topic}
		>
			<MatchingTopics />
		</Combobox>
	)
}
