import { Combobox, ComboboxLabel, ComboboxOption, useComboboxDeferredQuery } from 'ui/combobox'
import { foldText } from 'ui/core'
import { Field, Label, Message } from 'ui/fieldset'
import { topicOptions } from './topics.ts'

function MatchingTopics() {
	const query = foldText(useComboboxDeferredQuery())

	return topicOptions
		.filter((topic) => foldText(topic).includes(query))
		.map((topic) => (
			<ComboboxOption key={topic} value={topic}>
				<ComboboxLabel>{topic}</ComboboxLabel>
			</ComboboxOption>
		))
}

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Topic</Label>
			<Combobox placeholder="Search topics" displayValue={(topic: string) => topic}>
				<MatchingTopics />
			</Combobox>
			<Message>Select a topic.</Message>
		</Field>
	)
}
