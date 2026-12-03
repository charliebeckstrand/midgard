import { ColumnPicker, ColumnPickerLayout } from 'ui/column-picker'
import { Heading } from 'ui/heading'
import { Text } from 'ui/text'
import { getChildren, getKey, getLabel, levels, type Place, places } from './depots.ts'
import { useSelection } from './use-selection.ts'

const labels = new Map<string, string>()

for (const region of places) {
	labels.set(region.id, region.label)

	for (const city of region.children ?? []) labels.set(city.id, city.label)
}

export default function WithSummary() {
	const { selected, getState, isDisabled, onToggle, onToggleMany } = useSelection(places)

	return (
		<ColumnPickerLayout>
			<ColumnPicker<Place>
				aria-label="Depots"
				items={places}
				levels={levels}
				getKey={getKey}
				getLabel={getLabel}
				getChildren={getChildren}
				getState={getState}
				isDisabled={isDisabled}
				onToggle={onToggle}
				onToggleMany={onToggleMany}
			/>
			<section
				aria-labelledby="depots-selected"
				className="rounded-lg border border-zinc-950/10 p-4 dark:border-white/10"
			>
				<Heading id="depots-selected" level={3}>
					Selected
				</Heading>
				{selected.size === 0 ? (
					<Text tone="muted">Empty</Text>
				) : (
					<ul>
						{[...selected].map((key) => (
							<li key={key}>
								<Text>{labels.get(key) ?? key}</Text>
							</li>
						))}
					</ul>
				)}
			</section>
		</ColumnPickerLayout>
	)
}
