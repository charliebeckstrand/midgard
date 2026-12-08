import { ColumnPicker } from 'ui/column-picker'
import type { Place } from './depots.ts'
import { getKey, getLabel, levels } from './depots.ts'

export default function Loading() {
	return (
		<ColumnPicker<Place>
			aria-label="Depots"
			items={[]}
			levels={levels}
			loading
			getKey={getKey}
			getLabel={getLabel}
			getState={() => 'unchecked'}
			onToggle={() => {}}
			onToggleMany={() => {}}
		/>
	)
}
