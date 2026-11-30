import skeletons from 'virtual:docs/skeletons'
import { useState } from 'react'
import { Combobox, ComboboxLabel, ComboboxOption, useComboboxDeferredQuery } from 'ui/combobox'
import { foldText } from 'ui/core'

const FIRST = 'ButtonSkeleton'

function MatchingSkeletons() {
	const query = foldText(useComboboxDeferredQuery())

	return skeletons
		.filter(({ name }) => foldText(name).includes(query))
		.map(({ name }) => (
			<ComboboxOption key={name} value={name}>
				<ComboboxLabel>{name}</ComboboxLabel>
			</ComboboxOption>
		))
}

export default function SkeletonVariants() {
	const [selected, setSelected] = useState(FIRST)

	const Skeleton = skeletons.find(({ name }) => name === selected)?.component

	return (
		<>
			<Combobox<string>
				value={selected}
				onValueChange={(value) => setSelected(value ?? FIRST)}
				displayValue={(name) => name}
				placeholder="Search components"
				aria-label="Skeleton variant"
			>
				<MatchingSkeletons />
			</Combobox>
			{Skeleton && <Skeleton />}
		</>
	)
}
