import { Combobox, ComboboxLabel, ComboboxOption, useComboboxDeferredQuery } from 'ui/combobox'
import { foldText } from 'ui/core'
import { Field, Label, Message } from 'ui/fieldset'
import { topics } from '../../../data/topics.ts'

const options = [
	topics.accessibility,
	topics.designSystems,
	topics.performance,
	topics.serverRendering,
	topics.testing,
]

function MatchingTopics() {
	const query = foldText(useComboboxDeferredQuery())

	return options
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
