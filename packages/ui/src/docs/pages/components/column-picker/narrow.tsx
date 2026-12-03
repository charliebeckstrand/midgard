import { ColumnPicker } from 'ui/column-picker'
import { getChildren, getKey, getLabel, levels, type Place, places } from './depots.ts'
import { useSelection } from './use-selection.ts'

export default function Narrow() {
	const { getState, isDisabled, onToggle, onToggleMany } = useSelection(places)

	return (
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
			minColumnWidth={400}
		/>
	)
}
