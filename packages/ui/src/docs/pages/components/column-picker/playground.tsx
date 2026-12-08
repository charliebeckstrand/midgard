import type { ColumnPickerProps } from 'ui/column-picker'
import { ColumnPicker } from 'ui/column-picker'
import type { Place } from './depots.ts'
import { getChildren, getKey, getLabel, levels, places } from './depots.ts'
import { useSelection } from './use-selection.ts'

export default function ColumnPickerPlayground(props: Partial<ColumnPickerProps<Place>>) {
	const { getState, onToggle, onToggleMany } = useSelection(places)

	return (
		<ColumnPicker<Place>
			aria-label="Depots"
			items={places}
			levels={levels}
			getKey={getKey}
			getLabel={getLabel}
			getChildren={getChildren}
			getState={getState}
			onToggle={onToggle}
			onToggleMany={onToggleMany}
			{...props}
		/>
	)
}
