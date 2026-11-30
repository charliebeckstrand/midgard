import { useState } from 'react'
import { Combobox, ComboboxLabel, ComboboxOption, useComboboxDeferredQuery } from 'ui/combobox'
import { foldText } from 'ui/core'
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

export default function Controlled() {
	const [value, setValue] = useState<string | null>(null)

	return (
		<Combobox
			aria-label="Topic"
			placeholder="Search topics"
			displayValue={(topic) => topic}
			value={value}
			onValueChange={setValue}
		>
			<MatchingTopics />
		</Combobox>
	)
}
